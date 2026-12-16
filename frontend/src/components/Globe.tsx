import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Interactive particle globe — the primary entry point into COMPASS Studio.
 *
 * Visual approach adapted (light palette, new geometry and shaders) from the
 * MIT-licensed Lumen SaaS landing template by Vantle:
 *   reference/lumen/lumen-saas-landing-page-template/js/scene.js
 * See THIRD_PARTY_NOTICES.md for the licence notice.
 *
 * Interaction:
 * - Drag rotates the globe (with inertia).
 * - A short click, tap, or Enter/Space on the wrapper activates the entry, so
 *   rotating the globe never opens Studio by accident.
 * - The parent decides what activation means (navigate when signed in, start
 *   sign-in when not).
 * Rendering pauses while the globe is off-screen or the tab is hidden.
 */

const VIOLET = new THREE.Color("#635BFF");
const TEAL = new THREE.Color("#0FA99A");
const WARM = new THREE.Color("#FF805D");
const OCEAN = new THREE.Color("#A9B9D4");

interface DragState {
  active: boolean;
  lastX: number;
  lastY: number;
  moved: number;
  downAt: number;
  velocity: number;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Harmonic landmass filter (from the Lumen particle globe, MIT). */
function land(lat: number, lon: number): boolean {
  const v =
    Math.sin(lat * 2.1 + 0.6) * Math.cos(lon * 1.7 - 0.3) +
    0.55 * Math.sin(lon * 3.3 + lat * 1.3) +
    0.35 * Math.cos(lat * 5.1 - lon * 2.2);
  return v > 0.38 && Math.abs(lat) < 1.3;
}

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function GlobeField({ dragRef, reducedMotion, groupRef }: {
  dragRef: React.MutableRefObject<DragState>;
  reducedMotion: boolean;
  groupRef: React.MutableRefObject<THREE.Group | null>;
}) {
  const { gl, camera } = useThree();
  const mobile = typeof window !== "undefined" && window.innerWidth < 720;
  const count = mobile ? 5200 : 9000;

  const geometry = useMemo(() => {
    const rand = seeded(2026);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const alpha = new Float32Array(count);
    const tint = new THREE.Color();
    const radius = 2.0;

    for (let i = 0; i < count; i += 1) {
      let gx = 0;
      let gy = 1;
      let gz = 0;
      let onLand = false;
      let tries = 0;
      do {
        const k = Math.floor(rand() * 30000);
        const y = 1 - (k / 29999) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const t = GOLDEN * k;
        gx = Math.cos(t) * rad;
        gy = y;
        gz = Math.sin(t) * rad;
        onLand = land(Math.asin(gy), Math.atan2(gz, gx));
        tries += 1;
      } while (!onLand && tries < 3 && rand() < 0.85);

      // Sparse ocean specks float just above the surface to add depth.
      const r = onLand ? radius : radius + 0.02 + rand() * 0.05;
      positions.set([gx * r, gy * r, gz * r], i * 3);

      const band = Math.sin(gy * 2.6 + gx * 1.4) * 0.5 + 0.5;
      if (onLand) {
        if (i % 23 === 0) tint.copy(WARM);
        else tint.copy(TEAL).lerp(VIOLET, 0.25 + band * 0.7);
        sizes[i] = 0.05 + rand() * 0.028;
        alpha[i] = 0.9 + rand() * 0.1;
      } else {
        tint.copy(OCEAN);
        sizes[i] = 0.022 + rand() * 0.016;
        alpha[i] = 0.42 + rand() * 0.24;
      }
      colors.set([tint.r, tint.g, tint.b], i * 3);
    }

    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    buffer.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    buffer.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    buffer.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
    return buffer;
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uPx: { value: 600 },
      uTime: { value: 0 },
    }),
    [],
  );

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aAlpha;
          uniform float uPx;
          uniform float uTime;
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            p.y += sin(uTime * 0.6 + p.x * 1.4 + p.z) * 0.008;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = aSize * uPx / max(0.1, -mv.z);
            vColor = aColor;
            vAlpha = aAlpha;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            float a = smoothstep(0.5, 0.14, d);
            gl_FragColor = vec4(vColor, a * vAlpha);
          }
        `,
      }),
    [uniforms],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  // Pixel density for point sizing, kept correct on resize.
  useEffect(() => {
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 34;
    const heightPx = gl.domElement.height;
    uniforms.uPx.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
  }, [gl, camera, uniforms]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    uniforms.uTime.value += delta;
    if (!group) return;
    const drag = dragRef.current;
    if (drag.active) return;
    if (drag.velocity !== 0) {
      group.rotation.y += drag.velocity;
      drag.velocity *= 0.94;
      if (Math.abs(drag.velocity) < 0.00005) drag.velocity = 0;
    }
    if (!reducedMotion) group.rotation.y += Math.min(delta, 0.05) * 0.13;
  });

  const ringUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const ringMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: ringUniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec3 vN; varying vec3 vV;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vN; varying vec3 vV;
          void main() {
            vec3 n = normalize(vN), v = normalize(vV);
            float f = 1.0 - abs(dot(n, v));
            float rim = pow(f, 2.0);
            vec3 irid = 0.5 + 0.5 * cos(6.2831 * (f * 1.1 + vec3(0.0, 0.33, 0.67)) + uTime * 0.2);
            vec3 col = mix(vec3(0.39, 0.36, 1.0), irid, 0.4) * (0.35 + rim * 0.75);
            vec3 r = reflect(-v, n);
            float key = pow(max(dot(r, normalize(vec3(0.2, 1.0, 0.4))), 0.0), 48.0) * 0.9;
            float teal = pow(max(dot(r, normalize(vec3(-1.0, 0.1, -0.2))), 0.0), 20.0) * 0.55;
            col += vec3(1.0) * key + vec3(0.06, 0.72, 0.66) * teal;
            gl_FragColor = vec4(col * 1.25, clamp(rim * 1.05 + 0.08, 0.0, 0.95));
          }
        `,
      }),
    [ringUniforms],
  );

  useEffect(() => () => ringMaterial.dispose(), [ringMaterial]);

  useFrame((_, delta) => {
    ringUniforms.uTime.value += delta;
  });

  const metal = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#dfe5f2", metalness: 0.95, roughness: 0.18 }),
    [],
  );
  useEffect(() => () => metal.dispose(), [metal]);

  return (
    <group ref={groupRef} rotation={[0.18, 0.5, -0.2]}>
      <points geometry={geometry} material={material} frustumCulled={false} />

      {/* Soft inner body gives the particle globe depth on a light background */}
      <mesh>
        <sphereGeometry args={[1.93, 48, 36]} />
        <meshPhysicalMaterial
          color="#e9eefb"
          roughness={0.35}
          metalness={0.05}
          transparent
          opacity={0.45}
          clearcoat={0.4}
        />
      </mesh>

      {/* Fresnel glass halo ring (adapted from Lumen's glass ring) */}
      <mesh rotation={[1.2, 0.25, 0]} material={ringMaterial}>
        <torusGeometry args={[2.42, 0.17, 28, 140]} />
      </mesh>

      {/* Thin chrome orbits with accent beads */}
      <mesh rotation={[1.35, -0.4, 0.3]} material={metal}>
        <torusGeometry args={[2.82, 0.008, 6, 200]} />
      </mesh>
      <mesh rotation={[1.65, 0.55, -0.2]} material={metal}>
        <torusGeometry args={[3.08, 0.006, 6, 200]} />
      </mesh>
      <mesh position={[2.82, 0, 0]} rotation={[0, 0, 0]}>
        <sphereGeometry args={[0.05, 16, 16]} />
        <meshBasicMaterial color="#635BFF" />
      </mesh>
      <mesh position={[-1.9, 2.1, 1.0]}>
        <sphereGeometry args={[0.036, 16, 16]} />
        <meshBasicMaterial color="#14B8A6" />
      </mesh>
    </group>
  );
}

function StudioEnv() {
  const { gl, scene } = useThree();
  useEffect(() => {
    // Bright studio environment probe adapted from Lumen's buildEnv (MIT).
    const env = new THREE.Scene();
    env.background = new THREE.Color("#dfe6f5");
    const add = (w: number, h: number, color: string, intensity: number, pos: [number, number, number]) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
      );
      mesh.position.set(...pos);
      mesh.lookAt(0, 0, 0);
      env.add(mesh);
    };
    add(10, 3, "#ffffff", 3.0, [0, 8, 2]);
    add(2, 12, "#c9c4ff", 2.4, [-9, 0, -2]);
    add(2, 10, "#b8f1e8", 1.8, [8, -1, -4]);
    add(6, 6, "#ffffff", 1.2, [6, 2, 8]);
    add(14, 1, "#ffffff", 1.1, [0, -7, 3]);
    const pmrem = new THREE.PMREMGenerator(gl);
    const texture = pmrem.fromScene(env, 0.035).texture;
    scene.environment = texture;
    pmrem.dispose();
    env.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    });
    return () => {
      scene.environment = null;
      texture.dispose();
    };
  }, [gl, scene]);
  return null;
}

export interface GlobeProps {
  onEnter: () => void;
  caption?: string;
  hint?: string;
  ariaLabel?: string;
  className?: string;
}

export default function Globe({
  onEnter,
  caption = "Enter COMPASS Studio",
  hint = "Your workspace in 3D",
  ariaLabel = "Interactive globe. Drag to rotate, or press Enter to open COMPASS Studio.",
  className = "",
}: GlobeProps) {
  const shell = useRef<HTMLDivElement>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const dragRef = useRef<DragState>({ active: false, lastX: 0, lastY: 0, moved: 0, downAt: 0, velocity: 0 });
  const onEnterRef = useRef(onEnter);
  onEnterRef.current = onEnter;
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [hover, setHover] = useState(false);
  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  useEffect(() => {
    const element = shell.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      setVisible(entries[0]?.isIntersecting ?? true);
    }, { threshold: 0.05 });
    observer.observe(element);
    const onVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!canvasEl) return;
    const state = dragRef.current;
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      state.active = true;
      state.lastX = event.clientX;
      state.lastY = event.clientY;
      state.moved = 0;
      state.downAt = performance.now();
      state.velocity = 0;
      try {
        canvasEl.setPointerCapture(event.pointerId);
      } catch {
        /* capture is best effort */
      }
    };
    const onMove = (event: PointerEvent) => {
      if (!state.active) return;
      const dx = event.clientX - state.lastX;
      const dy = event.clientY - state.lastY;
      state.lastX = event.clientX;
      state.lastY = event.clientY;
      state.moved += Math.abs(dx) + Math.abs(dy);
      state.velocity = dx * 0.00045;
      const group = groupRef.current;
      if (group) {
        group.rotation.y += dx * 0.006;
        group.rotation.x = THREE.MathUtils.clamp(group.rotation.x + dy * 0.004, -1.1, 1.1);
      }
    };
    const onUp = (event: PointerEvent) => {
      if (!state.active) return;
      state.active = false;
      try {
        if (canvasEl.hasPointerCapture(event.pointerId)) canvasEl.releasePointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      const duration = performance.now() - state.downAt;
      if (state.moved < 7 && duration < 800) onEnterRef.current();
    };
    canvasEl.addEventListener("pointerdown", onDown);
    canvasEl.addEventListener("pointermove", onMove);
    canvasEl.addEventListener("pointerup", onUp);
    canvasEl.addEventListener("pointercancel", onUp);
    return () => {
      canvasEl.removeEventListener("pointerdown", onDown);
      canvasEl.removeEventListener("pointermove", onMove);
      canvasEl.removeEventListener("pointerup", onUp);
      canvasEl.removeEventListener("pointercancel", onUp);
    };
  }, [canvasEl]);

  return (
    <div
      ref={shell}
      className={`globe-shell ${className}`}
      data-hover={hover ? "true" : "false"}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      onClick={(event) => {
        // Keyboard and assistive activation arrives as a click on the wrapper, not on the canvas.
        if (event.target === shell.current) onEnterRef.current();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onEnterRef.current();
        }
      }}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      {hint && <div className="globe-hint">{hint}</div>}
      <Canvas
        dpr={[1, 1.75]}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        camera={{ position: [0, 0.35, 6.1], fov: 34 }}
        frameloop={visible && tabVisible ? "always" : "never"}
        onCreated={({ gl, camera }) => {
          camera.lookAt(0, 0.05, 0);
          setCanvasEl(gl.domElement);
        }}
      >
        <ambientLight intensity={0.9} />
        <directionalLight position={[4, 5, 6]} intensity={1.5} />
        <pointLight position={[-4, 1, 3]} intensity={16} color="#14B8A6" distance={10} decay={2} />
        <StudioEnv />
        <GlobeField dragRef={dragRef} reducedMotion={reducedMotion} groupRef={groupRef} />
      </Canvas>
      {caption && (
        <div className="globe-caption">
          <span className="pulse" aria-hidden="true" />
          {caption}
        </div>
      )}
    </div>
  );
}
