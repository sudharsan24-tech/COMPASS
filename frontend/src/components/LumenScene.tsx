import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

/**
 * The original Lumen 3D model, integrated from the MIT-licensed Lumen SaaS
 * landing template by Vantle (MiddleSugar7000):
 *   reference/lumen/lumen-saas-landing-page-template/js/scene.js
 *
 * Source: MIT License, Copyright (c) 2026 MiddleSugar7000 (https://middlesugar7000.x)
 * The scene below keeps the original geometry, shaders, materials, environment
 * probe, bloom pipeline, adaptive quality and pointer-driven motion. Two changes
 * are made for embedding:
 *  - the scene renders inside its own container canvas, with camera distance
 *    chosen so the whole model (core, glass ring, orbits and particle halo) is
 *    visible;
 *  - pointer coordinates are measured relative to this canvas, and the model
 *    returns to its idle pose when the pointer leaves.
 *
 * The scene uses the original dark backdrop (#07080b), ember accent (#ff6a2b)
 * and ACES filmic tone mapping. See THIRD_PARTY_NOTICES.md for the licence text.
 */

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

function makeSeeded(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface LumenSceneProps {
  /** Fired on an intentional click, tap, Enter or Space on the model. */
  onActivate?: () => void;
  ariaLabel?: string;
  className?: string;
  /**
   * World radius that must fit in the canvas. The largest Lumen particle sits
   * at radius 6.0, so the default shows the whole model with a small margin.
   */
  fitRadius?: number;
}

const LAND = (lat: number, lon: number) => {
  const v =
    Math.sin(lat * 2.1 + 0.6) * Math.cos(lon * 1.7 - 0.3) +
    0.55 * Math.sin(lon * 3.3 + lat * 1.3) +
    0.35 * Math.cos(lat * 5.1 - lon * 2.2);
  return v > 0.38;
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default function LumenScene({
  onActivate,
  ariaLabel = "Interactive 3D model. Move the cursor over it, or press Enter to select it.",
  className = "",
  fitRadius = 6.8,
}: LumenSceneProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const activateRef = useRef(onActivate);
  activateRef.current = onActivate;
  const optionsRef = useRef({ fitRadius });
  optionsRef.current = { fitRadius };

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    shell.appendChild(canvas);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ACCENT = new THREE.Color("#ff6a2b");
    const BG = new THREE.Color("#07080b");
    const compact = window.innerWidth < 900;

    // Original renderer configuration: antialias off (post passes handle edges),
    // high-performance GPU preference, no stencil buffer.
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
    let width = Math.max(1, shell.clientWidth);
    let height = Math.max(1, shell.clientHeight);
    // Original render-resolution budget: at most ~2.1M pixels (1.1M on mobile).
    const MAX_PIXELS = compact ? 1.1e6 : 2.1e6;
    let quality = 1;
    let useBloom = true;
    const isCompact = () => width < 720;
    const targetDpr = () => {
      const budget = Math.sqrt(MAX_PIXELS / (width * height));
      return Math.max(0.5, Math.min(window.devicePixelRatio || 1, isCompact() ? 1.5 : 1.25, budget) * quality);
    };
    renderer.setPixelRatio(targetDpr());
    renderer.setSize(width, height, false);
    renderer.setClearColor(BG, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    scene.background = BG;

    // Original telephoto camera: narrow 32-degree FOV (46 on tall screens).
    // The distance is computed so the whole model fits this container.
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100);
    const tanHalf = () => Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const fitDistance = () => {
      const aspect = width / height;
      const radius = optionsRef.current.fitRadius;
      // Fit the wide halo across the view width; keep enough height for the
      // chrome orbit rings (radius 2.9) at every aspect ratio.
      const halfHeight = Math.max(radius / aspect, 3.3);
      return halfHeight / tanHalf();
    };
    camera.position.set(0, 0, fitDistance());

    // ---------- Studio environment: softboxes, warm rim, faint cool fill ----------
    const buildEnv = () => {
      const env = new THREE.Scene();
      env.background = new THREE.Color("#050507");
      const box = (w: number, h: number, color: string, intensity: number, pos: [number, number, number]) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
        );
        m.position.set(...pos);
        m.lookAt(0, 0, 0);
        env.add(m);
      };
      box(10, 3, "#ffffff", 3.2, [0, 8, 2]); // key softbox above
      box(2, 12, "#ff6a2b", 4.0, [-9, 0, -2]); // warm rim left
      box(1.2, 10, "#ff8a4c", 2.2, [8, -1, -4]); // warm kicker right
      box(6, 6, "#c8d2e8", 0.22, [6, 2, 8]); // faint neutral fill front-right
      box(14, 1, "#ffffff", 1.4, [0, -7, 3]); // floor bounce strip
      box(3, 3, "#ffffff", 1.6, [-4, 3, 8]); // small front sparkle
      const pmrem = new THREE.PMREMGenerator(renderer);
      const tex = pmrem.fromScene(env, 0.035).texture;
      pmrem.dispose();
      env.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
        }
      });
      return tex;
    };
    const envTexture = buildEnv();
    scene.environment = envTexture;

    // ---------- Liquid chrome core ----------
    const world = new THREE.Group();
    scene.add(world);
    const coreGroup = new THREE.Group();
    world.add(coreGroup);

    const blobUniforms = { uTime: { value: 0 }, uAmp: { value: 0.14 }, uFreq: { value: 0.72 }, uHeat: { value: 0 } };
    const blobMat = new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 1, roughness: 0.09, envMapIntensity: 1.3 });
    blobMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, blobUniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
      uniform float uTime; uniform float uAmp; uniform float uFreq;
      varying float vDisp;
      ${NOISE}
      float field(vec3 p){
        float n = snoise(p*uFreq + vec3(0., uTime*.16, uTime*.09));
        n += .28*snoise(p*uFreq*2.2 - vec3(uTime*.14));
        return n;
      }
      vec3 disp(vec3 p){ return p + normalize(p) * field(normalize(p)) * uAmp; }`,
        )
        .replace(
          "#include <beginnormal_vertex>",
          `
      vec3 pN = normalize(position);
      vec3 tng = normalize(cross(pN, abs(pN.y) > .99 ? vec3(1.,0.,0.) : vec3(0.,1.,0.)));
      vec3 btg = normalize(cross(pN, tng));
      float e = .012;
      vec3 d0 = disp(position);
      vec3 d1 = disp(position + tng*e);
      vec3 d2 = disp(position + btg*e);
      vec3 objectNormal = normalize(cross(d1 - d0, d2 - d0));
      if (dot(objectNormal, pN) < 0.) objectNormal *= -1.;
      vDisp = field(pN);
      #ifdef USE_TANGENT
        vec3 objectTangent = vec3( tangent.xyz );
      #endif`,
        )
        .replace("#include <begin_vertex>", "vec3 transformed = d0;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vDisp; uniform float uHeat;")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
      float seam = smoothstep(-.55, -1.0, vDisp);
      totalEmissiveRadiance += vec3(1., .38, .12) * seam * (.18 + uHeat*.8);`,
        );
    };
    const blob = new THREE.Mesh(new THREE.SphereGeometry(1.15, compact ? 96 : 140, compact ? 72 : 100), blobMat);
    coreGroup.add(blob);

    // Glass halo ring (fresnel shader, original colours and additive blending)
    const glassMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vN; varying vec3 vV;
        void main(){
          vec3 n = normalize(vN), v = normalize(vV);
          float f = 1. - abs(dot(n, v));
          float rim = pow(f, 2.2);
          vec3 irid = .5 + .5 * cos(6.2831 * (f * 1.1 + vec3(0., .33, .67)) + uTime * .2);
          vec3 col = mix(vec3(1., .93, .88), irid, .35) * rim * .9;
          vec3 r = reflect(-v, n);
          float key = pow(max(dot(r, normalize(vec3(.2, 1., .4))), 0.), 60.) * 2.2;
          float warm = pow(max(dot(r, normalize(vec3(-1., .1, -.2))), 0.), 24.) * 1.4;
          col += vec3(key) + vec3(1., .45, .18) * warm;
          col += vec3(.035, .03, .03);
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    const glassRing = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.2, 32, 160), glassMat);
    glassRing.rotation.set(1.15, 0.25, 0);
    coreGroup.add(glassRing);

    // Thin chrome orbits with emissive beads
    const chrome = new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 1, roughness: 0.18, envMapIntensity: 1.4 });
    const orbitA = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.008, 6, 240), chrome);
    const orbitB = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.006, 6, 240), chrome);
    orbitA.rotation.set(1.35, -0.4, 0.3);
    orbitB.rotation.set(1.7, 0.55, -0.2);
    coreGroup.add(orbitA, orbitB);
    const beadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb48a").multiplyScalar(4) });
    const beadA = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 16), beadMat);
    const beadB = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 16, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffffff").multiplyScalar(3) }),
    );
    orbitA.add(beadA);
    orbitB.add(beadB);

    // ---------- Particle field: halo (state A), globe (B), fabric (C) ----------
    const COUNT = compact ? 6000 : 11000;
    const posA = new Float32Array(COUNT * 3);
    const posB = new Float32Array(COUNT * 3);
    const posC = new Float32Array(COUNT * 3);
    const rnd = new Float32Array(COUNT * 4);
    // A fixed seed keeps the particle layout stable between mounts and pages.
    const rand = makeSeeded(20261216);
    const gridN = Math.ceil(Math.sqrt(COUNT * 1.6));
    for (let i = 0; i < COUNT; i++) {
      // A: loose halo shell, flattened like an accretion disk
      const r = 2.6 + Math.pow(rand(), 1.6) * 3.4;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      posA.set(
        [r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.28 + (rand() - 0.5) * 0.5, r * Math.sin(ph) * Math.sin(th)],
        i * 3,
      );

      // B: globe. Fibonacci points; land points sit on the surface
      let gx: number;
      let gy: number;
      let gz: number;
      let tries = 0;
      let landHit = false;
      do {
        const k = Math.floor(rand() * 30000);
        const y = 1 - (k / 29999) * 2;
        const rad = Math.sqrt(1 - y * y);
        const t = GOLDEN * k;
        gx = Math.cos(t) * rad;
        gy = y;
        gz = Math.sin(t) * rad;
        landHit = LAND(Math.asin(gy), Math.atan2(gz, gx));
        tries++;
      } while (!landHit && tries < 3 && rand() < 0.85);
      const gr = landHit ? 2.15 : 2.15 + (rand() < 0.5 ? 0 : rand() * 0.05);
      posB.set([gx * gr, gy * gr, gz * gr], i * 3);

      // C: GPU fabric, wide plane grid (wave added in the shader)
      const gi = i % gridN;
      const gj = Math.floor(i / gridN);
      posC.set([(gi / gridN - 0.5) * 8.2, 0, (gj / gridN - 0.5) * 6.4], i * 3);

      rnd.set([rand(), rand(), rand(), landHit ? 1 : 0], i * 4);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(posA, 3));
    pGeo.setAttribute("posB", new THREE.BufferAttribute(posB, 3));
    pGeo.setAttribute("posC", new THREE.BufferAttribute(posC, 3));
    pGeo.setAttribute("rnd", new THREE.BufferAttribute(rnd, 4));

    const pUniforms = {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uPx: { value: renderer.getPixelRatio() },
      uAccent: { value: ACCENT.clone() },
      uAlpha: { value: 1 },
      uSwirl: { value: 1 },
    };
    const pMat = new THREE.ShaderMaterial({
      uniforms: pUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime, uMorph, uPx, uSwirl;
        attribute vec3 posB; attribute vec3 posC; attribute vec4 rnd;
        varying float vA; varying float vHot;
        ${NOISE}
        mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
        void main(){
          vec3 a = position;
          a.xz *= rot(uTime * (.05 + .08 * rnd.x) * uSwirl);
          a.y += sin(uTime*.6 + rnd.y*6.28) * .06;
          vec3 b = posB;
          b.xz *= rot(uTime * .12);
          b.yz *= rot(.35);
          vec3 c = posC;
          float w = snoise(vec3(c.x*.28, c.z*.28, uTime*.25));
          c.y = w * .5 + sin(c.x*1.1 + uTime*.8) * .1;
          c.yz *= rot(-.62);
          c.xz *= rot(.35);
          float m1 = smoothstep(0., 1., clamp(uMorph * 1.6 - rnd.z * .6, 0., 1.));
          float m2 = smoothstep(0., 1., clamp((uMorph - 1.) * 1.6 - rnd.z * .6, 0., 1.));
          vec3 p = mix(a, b, m1);
          p = mix(p, c, m2);
          float flight = sin(m1 * 3.1416) + sin(m2 * 3.1416);
          if (flight > .002) p += vec3(snoise(p*.6+uTime*.3), snoise(p*.6-uTime*.3), snoise(p*.6+7.)) * .35 * flight;
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          float hot = step(.93, rnd.x);
          float landBoost = mix(1., mix(.3, 1.35, rnd.w), m1 * (1. - m2));
          float sz = (1.1 + rnd.y * 1.7 + hot * 1.4) * landBoost;
          sz = mix(sz, 1.25 + hot * 1.6, m2);
          float pulse = pow(max(0., sin(posC.x*.9 + posC.z*.5 - uTime*2.2)), 18.);
          gl_PointSize = sz * uPx * (9. / -mv.z);
          vA = (.35 + .65 * rnd.x) * landBoost + m2 * (pulse * 1.6 + .15);
          vHot = hot;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uAccent; uniform float uAlpha;
        varying float vA; varying float vHot;
        void main(){
          vec2 uv = gl_PointCoord - .5;
          float d = length(uv);
          float a = smoothstep(.5, .0, d);
          a *= a;
          vec3 col = mix(vec3(.92,.94,1.), uAccent * 1.6, vHot);
          gl_FragColor = vec4(col, a * vA * uAlpha * .85);
        }`,
    });
    const points = new THREE.Points(pGeo, pMat);
    points.frustumCulled = false;
    world.add(points);

    // Ember core light inside the glass
    const emberCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 24, 24),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff7a3a").multiplyScalar(0) }),
    );
    coreGroup.add(emberCore);

    // ---------- Post: RenderPass -> half-res UnrealBloomPass -> OutputPass ----------
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(1, width / 2), Math.max(1, height / 2)), 0.55, 0.65, 0.82);
    const bloomSetSize = bloom.setSize.bind(bloom);
    bloom.setSize = (w: number, h: number) => bloomSetSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    // ---------- Pointer: original parallax + agitation, relative to this canvas ----------
    const mouse = { x: 0, y: 0, sx: 0, sy: 0, vel: 0 };
    let tracking = false;
    let downX = 0;
    let downY = 0;
    let downAt = 0;
    let moved = 0;

    const localPointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1));
      return { nx, ny };
    };
    const onPointerMove = (event: PointerEvent) => {
      const { nx, ny } = localPointer(event);
      mouse.vel = Math.min(1, mouse.vel + Math.hypot(nx - mouse.x, ny - mouse.y) * 2);
      mouse.x = nx;
      mouse.y = ny;
      if (tracking) moved += Math.abs(event.movementX) + Math.abs(event.movementY);
    };
    const onPointerLeave = () => {
      if (tracking) return;
      mouse.x = 0;
      mouse.y = 0;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      tracking = true;
      downX = event.clientX;
      downY = event.clientY;
      downAt = performance.now();
      moved = 0;
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!tracking) return;
      tracking = false;
      const travel = Math.hypot(event.clientX - downX, event.clientY - downY);
      const duration = performance.now() - downAt;
      // Intentional click or tap only. A drag never activates.
      if (travel < 8 && moved < 10 && duration < 700) activateRef.current?.();
    };
    const onPointerCancel = () => {
      tracking = false;
    };
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);

    // ---------- Resize: same DPR guard, composer sync, FOV rule as the reference ----------
    function resize() {
      width = Math.max(1, shell?.clientWidth ?? 1);
      height = Math.max(1, shell?.clientHeight ?? 1);
      renderer.setPixelRatio(targetDpr());
      renderer.setSize(width, height, false);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
      camera.aspect = width / height;
      camera.fov = width / height < 0.8 ? 46 : 32;
      camera.position.z = fitDistance();
      camera.updateProjectionMatrix();
      pUniforms.uPx.value = renderer.getPixelRatio();
    }
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(shell);

    // ---------- Render only while on screen and the tab is visible ----------
    let onScreen = true;
    let tabVisible = !document.hidden;
    const active = () => onScreen && tabVisible && quality > 0;
    const intersection = new IntersectionObserver(
      (entries) => {
        onScreen = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    intersection.observe(shell);
    const onVisibility = () => {
      tabVisible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);

    // ---------- Animation loop: original hero pose with idle motion and pointer response ----------
    const clock = new THREE.Clock();
    let t = 0;
    let raf = 0;
    let introStart: number | null = null;
    const cur = { heat: 0 };

    function adapt(dt: number) {
      if (settle > 0) {
        settle -= dt;
        return;
      }
      acc += dt;
      frames++;
      if (acc < 1.5) return;
      const avg = acc / frames;
      acc = 0;
      frames = 0;
      if (avg > 1 / 50) {
        if (quality > 0.6) {
          quality = Math.max(0.6, quality * 0.8);
          resize();
        } else if (useBloom) {
          useBloom = false;
        }
        settle = 0.6;
      }
    }
    let acc = 0;
    let frames = 0;
    let settle = 0;

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!active()) return;
      t += reduce ? dt * 0.15 : dt;
      if (introStart === null) introStart = now;
      const intro = reduce ? 1 : ease(clamp01((now - introStart) / 1800));

      mouse.sx = lerp(mouse.sx, mouse.x, 0.05);
      mouse.sy = lerp(mouse.sy, mouse.y, 0.05);
      mouse.vel *= 0.94;

      world.position.set(0, 0, 0);
      world.scale.setScalar(lerp(0.6, 1, intro));

      // Idle spin + damped pointer parallax (original hero motion)
      coreGroup.rotation.y = t * 0.18 + mouse.sx * 0.35;
      coreGroup.rotation.x = mouse.sy * 0.25 + Math.sin(t * 0.3) * 0.08;
      glassRing.rotation.z = t * 0.12;
      glassMat.uniforms.uTime.value = t;
      orbitA.rotation.z = t * 0.5;
      orbitB.rotation.z = -t * 0.36;
      beadA.position.set(2.55, 0, 0);
      beadB.position.set(2.9, 0, 0);
      points.rotation.y = mouse.sx * 0.12;
      points.rotation.x = mouse.sy * 0.06;

      // Liquid behaviour: calm at rest, agitated by pointer speed
      blobUniforms.uTime.value = t;
      blobUniforms.uAmp.value = lerp(blobUniforms.uAmp.value, 0.14 + mouse.vel * 0.16, 0.06);
      cur.heat = lerp(cur.heat, mouse.vel * 0.3, 0.05);
      blobUniforms.uHeat.value = cur.heat;
      (emberCore.material as THREE.MeshBasicMaterial).color.copy(ACCENT).multiplyScalar(cur.heat * 6);

      pUniforms.uTime.value = t;
      pUniforms.uMorph.value = 0;
      pUniforms.uSwirl.value = 1;
      pUniforms.uAlpha.value = intro;

      camera.position.x = mouse.sx * 0.25;
      camera.position.y = -mouse.sy * 0.18;
      camera.lookAt(0, 0, 0);

      bloom.strength = 0.48;
      if (useBloom) composer.render();
      else renderer.render(scene, camera);
      adapt(dt);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      scene.environment = null;
      envTexture.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else if (material) material.dispose();
      });
      (composer as unknown as { dispose?: () => void }).dispose?.();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, []);

  return (
    <div
      ref={shellRef}
      className={`lumen-stage${className ? ` ${className}` : ""}`}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activateRef.current?.();
        }
      }}
    />
  );
}
