import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/**
 * Cinematic 3D particle preloader.
 *
 * Particle engine, geometry, GLSL shaders, morph timing, spring interpolation,
 * text sampling and cursor physics are integrated from the MIT-licensed
 * Particle Manipulator project by Naini Vivekanand (kvik0802):
 *   reference/particle-manipulator/frontend/index.html
 *
 * The original file renders 150,000 additive particles with bloom and motion
 * trails on a black starfield. For COMPASS the engine keeps its 150,000-point
 * `THREE.Points` shader, cloud/sphere/text generators, spring morph with
 * per-particle delays, raycast cursor repulsion and click burst. The changes
 * below adapt presentation and lifecycle only:
 *   - premultiplied alpha blending on a white stage, using COMPASS indigo,
 *     ember, teal and near-black instead of neon additive glow; bloom, trails
 *     and the starfield are omitted because they do not work on a white stage;
 *   - deterministic seeded random values, a camera distance fitted to every
 *     aspect ratio, screen-space particle sizing, damped pointer tilt, pointer
 *     leave reset, reduced idle wobble on the wordmark and an exit dispersion;
 *   - stage timings, lifecycle cleanup and a telemetry object for verification.
 *
 * See THIRD_PARTY_NOTICES.md for the MIT licence text.
 */

export interface ParticlePreloaderProps {
  ready: boolean;
  onReveal: () => void;
  onDone: () => void;
}

type Phase = "emerge" | "orbit" | "brand" | "hold" | "exit" | "done";

interface PreloaderDiagnostics {
  particleCount: number;
  cssWidth: number;
  cssHeight: number;
  bufferWidth: number;
  bufferHeight: number;
  pixelRatio: number;
  fps: number;
  minFps: number | null;
  fpsSamples: number;
  phase: Phase;
  webgl: boolean;
  disposed: boolean;
  startedAt: number;
  readyAt: number | null;
  brandStartAt: number | null;
  brandDoneAt: number | null;
  revealAt: number | null;
  doneAt: number | null;
}

declare global {
  interface Window {
    __COMPASS_PRELOADER__?: PreloaderDiagnostics;
  }
}

interface PreloaderRuntime {
  ready: boolean;
  onReveal: () => void;
  onDone: () => void;
}

const STAGE1_MS = 800;
const ORBIT_HOLD_MS = 420;
const MORPH_MS = 1150;
const BRAND_HOLD_MS = 330;
const EXIT_MS = 800;

const DESKTOP_PARTICLES = 150000;
const COMPACT_PARTICLES = 80000;
const MAX_PIXELS_DESKTOP = 3840 * 2160; // true 4K drawing buffer, not a CSS upscale
const MAX_PIXELS_COMPACT = 2700000;
const PARTICLE_SIZE_CSS = 2.7;
const FOV_DEGREES = 60;
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(FOV_DEGREES / 2));
const SPHERE_FIT_RADIUS = 5.2;
const CLOUD_FIT_RADIUS = 6.8;
const TEXT_FIT_HALF_WIDTH = 10.4;
const TEXT_FIT_HALF_HEIGHT = 3.2;

const COLOR_INDIGO = "#4b44d6";
const COLOR_EMBER = "#ff6a2b";
const COLOR_TEAL = "#0f8f83";
const COLOR_INK = "#111111";

const VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uMouse3D;
uniform float uInteraction;
uniform float uParticleSize;
uniform float uBurstStrength;
uniform float uDisperse;
uniform float uTextness;
uniform float uAppear;
uniform float uColorBlend;
uniform vec3 uTargetColor;
uniform vec3 uPaletteEmber;
uniform vec3 uPaletteTeal;
attribute vec3 aStart;
attribute vec3 aEnd;
attribute float aDelay;
attribute float aSeed;
varying vec3 vColor;
varying float vAlpha;

// Particle Manipulator spring and hash/noise helpers (original implementation).
float spring(float t) {
  float s = 2.5553;
  float t1 = t - 1.;
  return t1 * t1 * ((s + 1.) * t1 + s) + 1.;
}
float h3(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}
float sn(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(
    mix(mix(h3(i), h3(i + vec3(1, 0, 0)), u.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), u.x), u.y),
    mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), u.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), u.x), u.y),
    u.z
  );
}

void main() {
  float stg = aDelay * .3;
  float p = spring(clamp((uProgress - stg) / (1. - stg), 0., 1.));
  vec3 pos = mix(aStart, aEnd, p);

  // Arc flight while morphing (original).
  float arc = sin(p * 3.14159);
  vec3 np = pos * .4 + vec3(uTime * .12);
  pos += vec3(
    (sn(np) - .5) * 2.,
    (sn(np + vec3(5.2, 1.3, 2.8)) - .5) * 2.,
    (sn(np + vec3(9.7, 3.1, 6.4)) - .5) * 2.
  ) * arc * 0.9;

  // Organic particle breathing. It is calmer while particles form the wordmark.
  float idle = 1. - smoothstep(0., .3, uProgress) + smoothstep(.8, 1., uProgress);
  float idleAmp = mix(1., .14, uTextness);
  float t1 = uTime * .55, t2 = uTime * .31, t3 = uTime * .19;
  pos.y += (sin(t1 + aSeed * 2.39) * .18 + sin(t2 + aSeed * 5.1) * .06) * idle * idleAmp;
  pos.x += (cos(t2 + aSeed * 1.73) * .10 + cos(t3 + aSeed * 3.7) * .04) * idle * idleAmp;
  pos.z += (sin(t3 + aSeed * 4.21) * .07) * idle * idleAmp;

  // Slow whole-structure float (original drift, reduced so the composition stays framed).
  pos.x += sin(uTime * .22) * .07;
  pos.y += cos(uTime * .17) * .05 + sin(uTime * .29) * .035;

  // Cursor repulsion in view-plane space (original, damped for the wordmark).
  vec3 toM = pos - uMouse3D;
  float dist = length(toM);
  if (dist < 5.) {
    float force = pow(1. - dist / 5., 2.);
    float burstScale = mix(1., .3, uTextness);
    pos += normalize(toM) * force * (uInteraction * 4. + uBurstStrength * 15. * burstScale);
  }

  // Exit dispersion: each particle flies outward along a noise direction.
  if (uDisperse > .0001) {
    float ed = clamp((uDisperse - aDelay * .3) / (1. - aDelay * .3), 0., 1.);
    vec3 dir = normalize(vec3(
      sn(vec3(aSeed * .37 + 1.7, 3.1, 5.3)) - .5,
      sn(vec3(aSeed * .37 + 7.9, 2.3, 9.1)) - .5,
      sn(vec3(aSeed * .37 + 4.7, 8.3, 3.9)) - .5
    ) + vec3(.0001));
    pos += dir * (ed * ed) * (8. + 10. * fract(aSeed * .017));
  }

  vec4 mv = modelViewMatrix * vec4(pos, 1.);
  gl_Position = projectionMatrix * mv;

  float twinkle = sin(uTime * (1.5 + aSeed * 2.) + aSeed * 10.) * .3 + .7;
  gl_PointSize = clamp(uParticleSize * (380. / -mv.z), .6, 8.) * twinkle;

  // Shape-aware colour: indigo base with ember and teal particles on the sphere,
  // pure near-black particles on the COMPASS wordmark.
  float distC = length(aEnd) / 6., core = 1. - clamp(distC, 0., 1.);
  float palettePick = fract(aSeed * .137);
  vec3 otherColor = palettePick < .68 ? uPaletteEmber : uPaletteTeal;
  vec3 baseColor = mix(uTargetColor, otherColor, uColorBlend);
  float glossy = pow(core, 2.5) * .14 * (1. - uTextness * .9);
  vColor = mix(baseColor, vec3(1.), glossy);
  vColor += sin(aSeed * 10. + uTime) * .035;
  vAlpha = smoothstep(60., 2., -mv.z) * (.34 + core * .50) * uAppear;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 uv = gl_PointCoord - .5;
  float d = length(uv);
  if (d > .5) discard;
  float core = smoothstep(.5, 0., d);
  float spec = exp(-d * 15.) * .8;
  float halo = exp(-d * 4.) * .25;
  float intensity = core * .4 + spec + halo;
  gl_FragColor = vec4(vColor * intensity, vAlpha * intensity);
  #include <colorspace_fragment>
}
`;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth01 = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const damp = (current: number, target: number, rate: number, dt: number) => lerp(current, target, 1 - Math.exp(-rate * dt));

// Deterministic pseudo-random sequence (mulberry32), same generator used by LumenScene.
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

function spring(t: number): number {
  const s = 2.5553;
  const t1 = t - 1;
  return t1 * t1 * ((s + 1) * t1 + s) + 1;
}

/**
 * Original Particle Manipulator geometry generators. Only the random source is
 * injected so layouts stay reproducible between loads.
 */
function spherePoints(n: number, r = 4.2): Float32Array {
  const p = new Float32Array(n * 3);
  const ph = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const rr = Math.sqrt(1 - y * y);
    const t = ph * i;
    p[i * 3] = Math.cos(t) * rr * r;
    p[i * 3 + 1] = y * r;
    p[i * 3 + 2] = Math.sin(t) * rr * r;
  }
  return p;
}

function cloudPoints(n: number, rng: () => number): Float32Array {
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    const r = Math.cbrt(rng()) * 10;
    p[i * 3] = r * Math.sin(ph) * Math.cos(t);
    p[i * 3 + 1] = r * Math.sin(ph) * Math.sin(t);
    p[i * 3 + 2] = r * Math.cos(ph);
  }
  return p;
}

/**
 * Original particle-to-text sampler: draw the word onto a hidden canvas, read
 * its pixels and place particles on the filled glyph pixels.
 */
function textPoints(word: string, n: number, rng: () => number): Float32Array {
  const cv = document.createElement("canvas");
  cv.width = 2048;
  cv.height = 1024;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  if (!cx) return spherePoints(n, 4.2);
  let fs = 480;
  cx.font = `700 ${fs}px "Geist", Arial, sans-serif`;
  while (cx.measureText(word.toUpperCase()).width > 1880 && fs > 60) {
    fs -= 10;
    cx.font = `700 ${fs}px "Geist", Arial, sans-serif`;
  }
  cx.fillStyle = "#fff";
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.fillText(word.toUpperCase(), 1024, 512);
  const data = cx.getImageData(0, 0, 2048, 1024).data;
  const px: number[] = [];
  for (let y = 0; y < 1024; y += 2) {
    for (let x = 0; x < 2048; x += 2) {
      if (data[(y * 2048 + x) * 4 + 3] > 120) px.push(x, y);
    }
  }
  if (px.length < 10) return spherePoints(n, 4.2);
  const p = new Float32Array(n * 3);
  const samples = px.length / 2;
  for (let i = 0; i < n; i++) {
    const pi = Math.floor(rng() * samples) * 2;
    p[i * 3] = (px[pi] / 2048 - 0.5) * 20;
    p[i * 3 + 1] = -(px[pi + 1] / 1024 - 0.5) * 10;
    p[i * 3 + 2] = (rng() - 0.5) * 0.9;
  }
  return p;
}

function createDiagnostics(coarse: boolean): PreloaderDiagnostics {
  return {
    particleCount: coarse ? COMPACT_PARTICLES : DESKTOP_PARTICLES,
    cssWidth: window.innerWidth,
    cssHeight: window.innerHeight,
    bufferWidth: 0,
    bufferHeight: 0,
    pixelRatio: 1,
    fps: 0,
    minFps: null,
    fpsSamples: 0,
    phase: "emerge",
    webgl: true,
    disposed: false,
    startedAt: performance.now(),
    readyAt: null,
    brandStartAt: null,
    brandDoneAt: null,
    revealAt: null,
    doneAt: null,
  };
}

function setupParticleScene(
  canvas: HTMLCanvasElement,
  overlay: HTMLDivElement,
  runtimeRef: MutableRefObject<PreloaderRuntime>,
): () => void {
  const coarse =
    window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 720px)").matches;
  const N = coarse ? COMPACT_PARTICLES : DESKTOP_PARTICLES;
  const diagnostics = createDiagnostics(coarse);
  window.__COMPASS_PRELOADER__ = diagnostics;
  const tagline = overlay.querySelector<HTMLElement>(".compass-preloader__tagline");

  let disposed = false;
  let raf = 0;
  let renderer: THREE.WebGLRenderer | null = null;

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      stencil: false,
    });
  } catch (error) {
    diagnostics.disposed = true;
    throw error;
  }

  try {
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV_DEGREES, 1, 0.1, 1000);
    const controls = new OrbitControls(camera, canvas);
    controls.enableRotate = false;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.55;
    controls.target.set(0, 0, 0);

    // ---------- Geometry: original cloud -> sphere -> "COMPASS" pixel sampling ----------
    const rng = makeSeeded(20261217);
    const cloudStart = cloudPoints(N, rng);
    for (let i = 0; i < cloudStart.length; i++) cloudStart[i] *= 0.64;
    const aStart = cloudStart;
    const aEnd = spherePoints(N, 4.2);
    const delays = new Float32Array(N);
    const seeds = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      delays[i] = rng();
      seeds[i] = rng() * 1000;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("aStart", new THREE.BufferAttribute(aStart, 3));
    geo.setAttribute("aEnd", new THREE.BufferAttribute(aEnd, 3));
    geo.setAttribute("aDelay", new THREE.BufferAttribute(delays, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    // Required by THREE.Points; the shader uses aStart/aEnd instead.
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));

    const uniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uMouse3D: { value: new THREE.Vector3(0, 0, -100) },
      uInteraction: { value: 0.5 },
      uParticleSize: { value: PARTICLE_SIZE_CSS },
      uBurstStrength: { value: 0 },
      uDisperse: { value: 0 },
      uTextness: { value: 0 },
      uAppear: { value: 0 },
      uColorBlend: { value: 1 },
      uTargetColor: { value: new THREE.Color(COLOR_INDIGO) },
      uPaletteEmber: { value: new THREE.Color(COLOR_EMBER) },
      uPaletteTeal: { value: new THREE.Color(COLOR_TEAL) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      premultipliedAlpha: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    const group = new THREE.Group();
    group.add(points);
    scene.add(group);

    // ---------- Framing: fit the whole sphere and the whole word at every aspect ----------
    const sphereDistance = () => SPHERE_FIT_RADIUS / (TAN_HALF_FOV * Math.min(1, camera.aspect));
    const textDistance = () =>
      Math.max(
        TEXT_FIT_HALF_HEIGHT / TAN_HALF_FOV,
        TEXT_FIT_HALF_WIDTH / (TAN_HALF_FOV * camera.aspect),
      );
    const cloudDistance = () => CLOUD_FIT_RADIUS / (TAN_HALF_FOV * Math.min(1, camera.aspect));

    let width = Math.max(1, window.innerWidth);
    let height = Math.max(1, window.innerHeight);
    let quality = 1;
    let currentDist = cloudDistance();
    let targetIsText = false;

    function applySize(resetDistance: boolean) {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      const budget = coarse ? MAX_PIXELS_COMPACT : MAX_PIXELS_DESKTOP;
      const cap = coarse ? 1.5 : 2;
      const budgetDpr = Math.sqrt(budget / (width * height));
      const dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, cap, budgetDpr) * quality);
      renderer!.setPixelRatio(dpr);
      renderer!.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (resetDistance) {
        currentDist = cloudDistance();
        camera.position.set(0, 0, currentDist);
      }
      diagnostics.cssWidth = width;
      diagnostics.cssHeight = height;
      diagnostics.bufferWidth = canvas.width;
      diagnostics.bufferHeight = canvas.height;
      diagnostics.pixelRatio = dpr;
    }
    applySize(true);
    controls.update(0);

    // ---------- Original cursor physics: raycast onto a view-facing plane ----------
    const raycaster = new THREE.Raycaster();
    const iPlane = new THREE.Plane();
    const planeNormal = new THREE.Vector3();
    const origin = new THREE.Vector3();
    const mouse2D = new THREE.Vector2();
    const mouseHit = new THREE.Vector3();
    const mouseTarget = new THREE.Vector3(0, 0, -100);
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let pointerActive = false;
    let burst = 0;
    let burstHoldUntil = 0;

    const setPointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = clamp01((event.clientX - rect.left) / Math.max(1, rect.width));
      const ny = clamp01((event.clientY - rect.top) / Math.max(1, rect.height));
      mouse2D.set(nx * 2 - 1, -(ny * 2 - 1));
      pointer.tx = mouse2D.x;
      pointer.ty = mouse2D.y;
      pointerActive = true;
    };
    const onPointerMove = (event: PointerEvent) => setPointer(event);
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      setPointer(event);
      burst = 1;
      burstHoldUntil = performance.now() + 120;
    };
    const onPointerUp = (event: PointerEvent) => {
      // Mouse keeps tracking after release. Touch interaction ends with the finger.
      if (event.pointerType !== "mouse") {
        pointerActive = false;
        pointer.tx = 0;
        pointer.ty = 0;
      }
    };
    const onPointerLeave = () => {
      pointerActive = false;
      pointer.tx = 0;
      pointer.ty = 0;
    };
    const onPointerCancel = () => {
      pointerActive = false;
      pointer.tx = 0;
      pointer.ty = 0;
    };
    const onBlur = () => onPointerLeave();
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("blur", onBlur);

    // ---------- Block page scrolling only while the overlay is active ----------
    const preventScroll = (event: Event) => event.preventDefault();
    const blockScroll = () => {
      window.addEventListener("wheel", preventScroll, { passive: false });
      window.addEventListener("touchmove", preventScroll, { passive: false });
    };
    const releaseScroll = () => {
      window.removeEventListener("wheel", preventScroll);
      window.removeEventListener("touchmove", preventScroll);
    };
    blockScroll();

    // ---------- Timeline and morph state ----------
    const startedAt = diagnostics.startedAt;
    let phase: Phase = "emerge";
    let orbitStart = 0;
    let holdStart = 0;
    let exitStart = 0;
    let morphing = false;
    let morphStart = 0;
    let morphDuration = MORPH_MS;
    let textness = 0;
    let simTime = 0;
    let revealed = false;
    let done = false;
    let smoothFrames = 0;
    let lastRawDt = 1 / 60;

    const colorAnim = {
      active: false,
      start: 0,
      duration: 620,
      from: new THREE.Color(COLOR_INDIGO),
      to: new THREE.Color(COLOR_INK),
      blendFrom: 1,
      blendTo: 0,
    };

    function setPhase(next: Phase) {
      phase = next;
      overlay.dataset.phase = next;
      diagnostics.phase = next;
    }

    function beginBrand(nowMs: number) {
      const target = textPoints("COMPASS", N, rng);
      const sa = geo.attributes.aStart as THREE.BufferAttribute;
      const ea = geo.attributes.aEnd as THREE.BufferAttribute;
      const cp = uniforms.uProgress.value;
      // Original Particle Manipulator hand-off: bake the current interpolated
      // positions into aStart, put the new target in aEnd and restart progress.
      for (let i = 0; i < N; i++) {
        const ix = i * 3;
        const stg = delays[i] * 0.3;
        const rp = Math.max(0, Math.min(1, (cp - stg) / (1 - stg)));
        const p = spring(rp);
        sa.array[ix] = sa.array[ix] + (ea.array[ix] - sa.array[ix]) * p;
        sa.array[ix + 1] = sa.array[ix + 1] + (ea.array[ix + 1] - sa.array[ix + 1]) * p;
        sa.array[ix + 2] = sa.array[ix + 2] + (ea.array[ix + 2] - sa.array[ix + 2]) * p;
        ea.array[ix] = target[ix];
        ea.array[ix + 1] = target[ix + 1];
        ea.array[ix + 2] = target[ix + 2];
      }
      sa.needsUpdate = true;
      ea.needsUpdate = true;
      uniforms.uProgress.value = 0;
      morphing = true;
      morphStart = performance.now();
      morphDuration = MORPH_MS;
      targetIsText = true;
      colorAnim.from.copy(uniforms.uTargetColor.value);
      colorAnim.to.set(COLOR_INK);
      colorAnim.blendFrom = uniforms.uColorBlend.value;
      colorAnim.blendTo = 0;
      colorAnim.start = nowMs;
      colorAnim.active = true;
      diagnostics.brandStartAt = nowMs;
      setPhase("brand");
    }

    function beginExit(nowMs: number) {
      if (revealed) return;
      revealed = true;
      exitStart = nowMs;
      diagnostics.revealAt = nowMs;
      releaseScroll();
      overlay.classList.add("is-exiting");
      overlay.style.pointerEvents = "none";
      setPhase("exit");
      runtimeRef.current.onReveal();
    }

    function finish() {
      if (done) return;
      done = true;
      diagnostics.doneAt = performance.now();
      dispose();
      runtimeRef.current.onDone();
    }

    // ---------- Render loop ----------
    const clock = new THREE.Clock();
    let fpsFrames = 0;
    let fpsAccum = 0;
    let fpsWarmupUntil = startedAt + 300;

    function frame() {
      if (disposed) return;
      raf = requestAnimationFrame(frame);
      const rawDt = clock.getDelta();
      if (document.hidden) return;
      const dt = Math.min(rawDt, 0.05);
      const now = performance.now();
      const elapsedMs = now - startedAt;
      simTime += dt;

      if (runtimeRef.current.ready && diagnostics.readyAt === null) diagnostics.readyAt = now;

      // Measured frame rate over half-second windows.
      if (now > fpsWarmupUntil && rawDt > 0 && rawDt < 0.25) {
        fpsFrames += 1;
        fpsAccum += rawDt;
        if (fpsAccum >= 0.5) {
          const fps = Math.round(fpsFrames / fpsAccum);
          diagnostics.fps = fps;
          diagnostics.fpsSamples += 1;
          diagnostics.minFps = diagnostics.minFps === null ? fps : Math.min(diagnostics.minFps, fps);
          fpsFrames = 0;
          fpsAccum = 0;
        }
        lastRawDt = rawDt;
      }

      // Stage 1: particles appear and contract from the cloud into the sphere.
      if (phase === "emerge") {
        uniforms.uProgress.value = clamp01(elapsedMs / STAGE1_MS);
        if (elapsedMs >= STAGE1_MS) {
          uniforms.uProgress.value = 1;
          orbitStart = now;
          setPhase("orbit");
        }
      } else if (phase === "orbit") {
        // Stage 2: the sphere keeps rotating and breathing until the app is ready.
        if (runtimeRef.current.ready && now - orbitStart >= ORBIT_HOLD_MS) beginBrand(now);
      } else if (phase === "hold") {
        // Full wordmark has been visible for a short beat before the dissolve.
        if (now - holdStart >= BRAND_HOLD_MS) beginExit(now);
      }

      // Morph progress for the sphere -> COMPASS transformation.
      if (morphing) {
        const t = Math.min((now - morphStart) / morphDuration, 1);
        uniforms.uProgress.value = t;
        if (t >= 1) {
          morphing = false;
          uniforms.uProgress.value = 1;
          if (phase === "brand") {
            holdStart = now;
            tagline?.classList.add("is-visible");
            diagnostics.brandDoneAt = now;
            setPhase("hold");
          }
        }
      }

      // Stage 4: outward dispersion; the CSS overlay fades in parallel.
      if (phase === "exit") {
        const p = clamp01((now - exitStart) / EXIT_MS);
        uniforms.uDisperse.value = smooth01(p);
        if (p >= 1) {
          finish();
          return;
        }
      }

      // Colour hand-off: indigo/ember/teal sphere -> near-black wordmark.
      if (colorAnim.active) {
        const k = clamp01((now - colorAnim.start) / colorAnim.duration);
        const e = smooth01(k);
        uniforms.uTargetColor.value.copy(colorAnim.from).lerp(colorAnim.to, e);
        uniforms.uColorBlend.value = lerp(colorAnim.blendFrom, colorAnim.blendTo, e);
        if (k >= 1) colorAnim.active = false;
      }

      // Appearance ramp during the first moments of stage 1.
      uniforms.uAppear.value = smooth01(elapsedMs / 420);
      uniforms.uTime.value = simTime;

      // Wordmark focus controls idle wobble, cursor strength and rotation.
      const wantsText = targetIsText ? 1 : 0;
      textness = damp(textness, wantsText, 3.4, dt);
      uniforms.uTextness.value = textness;
      uniforms.uInteraction.value = lerp(0.5, 0.13, textness);

      // Pointer tracking, tilt and smooth return to idle on pointer leave.
      pointer.x = damp(pointer.x, pointer.tx, 4.5, dt);
      pointer.y = damp(pointer.y, pointer.ty, 4.5, dt);
      const tilt = lerp(1, 0.14, textness);
      group.rotation.y = pointer.x * 0.26 * tilt;
      group.rotation.x = pointer.y * 0.15 * tilt;

      // Original cursor-repulsion plane, computed in the canvas' current frame.
      if (pointerActive) {
        planeNormal.set(0, 0, 1).applyQuaternion(camera.quaternion);
        iPlane.setFromNormalAndCoplanarPoint(planeNormal, origin);
        raycaster.setFromCamera(mouse2D, camera);
        if (raycaster.ray.intersectPlane(iPlane, mouseHit)) mouseTarget.copy(mouseHit);
      } else {
        mouseTarget.set(0, 0, -100);
      }
      uniforms.uMouse3D.value.lerp(mouseTarget, 1 - Math.exp(-6 * dt));

      if (now > burstHoldUntil) {
        burst *= Math.exp(-7.8 * dt);
        if (burst < 0.002) burst = 0;
      }
      uniforms.uBurstStrength.value = burst;

      // Camera move: sphere framing -> text framing; auto-rotation eases down for legibility.
      currentDist = damp(currentDist, targetIsText ? textDistance() : sphereDistance(), 3.0, dt);
      camera.position.setLength(currentDist);
      controls.autoRotateSpeed = damp(controls.autoRotateSpeed, targetIsText ? 0.05 : 0.55, 3.0, dt);
      controls.update(dt);

      // Keep particle size at a constant on-screen size while the camera moves.
      uniforms.uParticleSize.value = PARTICLE_SIZE_CSS * renderer!.getPixelRatio() * (currentDist / 380);

      renderer!.render(scene, camera);

      // Adaptive quality: repeated slow frames lower the drawing-buffer DPR.
      if (elapsedMs > 600 && lastRawDt > 1 / 38) {
        smoothFrames += 1;
        if (smoothFrames > 36 && quality > 0.55) {
          quality = Math.max(0.55, quality - 0.15);
          smoothFrames = 0;
          applySize(false);
        }
      } else {
        smoothFrames = Math.max(0, smoothFrames - 0.5);
      }
    }

    const onResize = () => applySize(false);
    const onVisibility = () => {
      if (document.hidden) {
        clock.getDelta();
        fpsFrames = 0;
        fpsAccum = 0;
      }
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);

    raf = requestAnimationFrame(frame);

    function dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      releaseScroll();
      controls.dispose();
      geo.dispose();
      mat.dispose();
      renderer!.dispose();
      renderer!.forceContextLoss();
      diagnostics.disposed = true;
      diagnostics.phase = "done";
      if (diagnostics.doneAt === null) diagnostics.doneAt = performance.now();
    }

    return dispose;
  } catch (error) {
    try {
      renderer.dispose();
      renderer.forceContextLoss();
    } catch {
      /* the context could not be created or was already lost */
    }
    diagnostics.disposed = true;
    throw error;
  }
}

function makeFallbackDiagnostics(webgl: boolean): PreloaderDiagnostics {
  return {
    particleCount: 0,
    cssWidth: window.innerWidth,
    cssHeight: window.innerHeight,
    bufferWidth: 0,
    bufferHeight: 0,
    pixelRatio: 1,
    fps: 0,
    minFps: null,
    fpsSamples: 0,
    phase: "emerge",
    webgl,
    disposed: false,
    startedAt: performance.now(),
    readyAt: null,
    brandStartAt: null,
    brandDoneAt: null,
    revealAt: null,
    doneAt: null,
  };
}

function FallbackPreloader({
  ready,
  onReveal,
  onDone,
  reduced = false,
}: ParticlePreloaderProps & { reduced?: boolean }) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<PreloaderRuntime>({ ready, onReveal, onDone });
  runtimeRef.current = { ready, onReveal, onDone };

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const diagnostics = makeFallbackDiagnostics(false);
    window.__COMPASS_PRELOADER__ = diagnostics;
    const startedAt = diagnostics.startedAt;
    const minMs = reduced ? 300 : 700;
    const exitMs = reduced ? 160 : 600;
    let revealed = false;
    let done = false;
    let exitTimer = 0;
    let pollTimer = 0;

    const finish = () => {
      if (done) return;
      done = true;
      diagnostics.doneAt = performance.now();
      diagnostics.disposed = true;
      diagnostics.phase = "done";
      runtimeRef.current.onDone();
    };

    const exit = () => {
      if (revealed) return;
      revealed = true;
      const now = performance.now();
      diagnostics.phase = "exit";
      diagnostics.brandStartAt = startedAt;
      diagnostics.brandDoneAt = now;
      diagnostics.revealAt = now;
      overlay.dataset.phase = "exit";
      overlay.classList.add("is-exiting");
      overlay.style.pointerEvents = "none";
      runtimeRef.current.onReveal();
      exitTimer = window.setTimeout(finish, exitMs);
    };

    const check = () => {
      if (done || revealed) return;
      if (runtimeRef.current.ready) diagnostics.readyAt = diagnostics.readyAt ?? performance.now();
      if (performance.now() - startedAt >= minMs && runtimeRef.current.ready) exit();
      else pollTimer = window.setTimeout(check, 50);
    };
    check();

    return () => {
      done = true;
      window.clearTimeout(exitTimer);
      window.clearTimeout(pollTimer);
      diagnostics.disposed = true;
    };
  }, [reduced]);

  return (
    <div
      ref={overlayRef}
      className={`compass-preloader compass-preloader--fallback${reduced ? " is-reduced" : ""}`}
      data-phase="emerge"
      data-webgl="false"
      role="status"
      aria-live="polite"
      aria-label="Loading COMPASS"
    >
      <div className="compass-preloader__wordmark" aria-hidden="true">
        COMPASS
      </div>
      <div className="compass-preloader__tagline is-visible" aria-hidden="true">
        From Education to Industry.
      </div>
      <span className="sr-only">Loading COMPASS.</span>
    </div>
  );
}

function CinematicPreloader(props: ParticlePreloaderProps) {
  const { ready, onReveal, onDone } = props;
  const [failed, setFailed] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runtimeRef = useRef<PreloaderRuntime>({ ready, onReveal, onDone });
  runtimeRef.current = { ready, onReveal, onDone };

  useEffect(() => {
    if (failed) return;
    const overlay = overlayRef.current;
    const canvas = canvasRef.current;
    if (!overlay || !canvas) return;
    let dispose: (() => void) | undefined;
    try {
      dispose = setupParticleScene(canvas, overlay, runtimeRef);
    } catch (error) {
      console.warn("COMPASS preloader: WebGL is unavailable, using the static preloader.", error);
      if (window.__COMPASS_PRELOADER__) window.__COMPASS_PRELOADER__.disposed = true;
      setFailed(true);
      return;
    }
    return () => dispose?.();
  }, [failed]);

  if (failed) {
    return <FallbackPreloader ready={ready} onReveal={onReveal} onDone={onDone} />;
  }

  return (
    <div
      ref={overlayRef}
      className="compass-preloader"
      data-phase="emerge"
      data-webgl="true"
      role="status"
      aria-live="polite"
      aria-label="Loading COMPASS"
    >
      <canvas ref={canvasRef} className="compass-preloader__canvas" aria-hidden="true" />
      <div className="compass-preloader__tagline" aria-hidden="true">
        From Education to Industry.
      </div>
      <span className="sr-only">Loading COMPASS.</span>
    </div>
  );
}

export default function ParticlePreloader(props: ParticlePreloaderProps) {
  const reduced = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  if (reduced) {
    return <FallbackPreloader {...props} reduced />;
  }
  return <CinematicPreloader {...props} />;
}
