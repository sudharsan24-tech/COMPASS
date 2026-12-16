import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import gsap from "gsap";
import { api } from "../services/api";
import { Badge, ErrorNote, Progress, Skeleton } from "../components/ui";
import type { StudioState } from "../types";
import {
  STATIONS,
  STATION_BY_SLUG,
  ROOM_VIEW,
  ROOM_BOUNDS,
  type Station,
  type StationKind,
} from "./stations";
import { createStudioTextures } from "./textures";
import { StudioWorld, type QualityMode, type StudioShared } from "./Room";

/* ------------------------------------------------------------------ */
/* Camera: goal derived from real world-space object bounds            */
/* ------------------------------------------------------------------ */
const goalBox = new THREE.Box3();
const goalCentre = new THREE.Vector3();
const goalSphere = new THREE.Sphere();

interface CameraState {
  px: number;
  py: number;
  pz: number;
  tx: number;
  ty: number;
  tz: number;
}

function overviewState(): CameraState {
  return {
    px: ROOM_VIEW.position[0],
    py: ROOM_VIEW.position[1],
    pz: ROOM_VIEW.position[2],
    tx: ROOM_VIEW.lookAt[0],
    ty: ROOM_VIEW.lookAt[1],
    tz: ROOM_VIEW.lookAt[2],
  };
}

/**
 * Camera goal for a station:
 *   1. Measure the station's real world-space bounds (Box3 / bounding sphere).
 *   2. Fit the sphere inside both the vertical and horizontal field of view.
 *   3. Place the camera on the object's front side: centre + front × distance.
 *   4. Clamp inside the room so the camera never passes through a wall.
 */
function computeGoal(
  station: Station | null,
  registry: Map<StationKind, THREE.Object3D>,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
): CameraState {
  if (!station) return overviewState();
  const aspect = Math.max(0.35, width / Math.max(1, height));
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

  const target = new THREE.Vector3(station.position[0], station.position[1], station.position[2]);
  let radius = 0.45;
  const object = registry.get(station.slug);
  if (object) {
    object.updateWorldMatrix(true, true);
    goalBox.setFromObject(object);
    if (!goalBox.isEmpty()) {
      goalBox.getCenter(goalCentre);
      target.copy(goalCentre);
      goalBox.getBoundingSphere(goalSphere);
      radius = Math.max(0.25, goalSphere.radius);
    }
  }
  target.x += station.anchor[0];
  target.y += station.anchor[1] + (station.lookLift ?? 0);
  target.z += station.anchor[2];

  const distV = radius / Math.sin(vFov / 2);
  const distH = radius / Math.sin(hFov / 2);
  const zoom = station.zoom ?? 1;
  const distance = Math.max(station.minDistance, Math.max(distV, distH) * 1.06 * zoom + 0.1);

  const front = new THREE.Vector3(station.front[0], station.front[1], station.front[2]).normalize();
  const goal = target.clone().add(front.multiplyScalar(distance));
  goal.x = THREE.MathUtils.clamp(goal.x, ROOM_BOUNDS.minX, ROOM_BOUNDS.maxX);
  goal.y = THREE.MathUtils.clamp(goal.y, ROOM_BOUNDS.minY, ROOM_BOUNDS.maxY);
  goal.z = THREE.MathUtils.clamp(goal.z, ROOM_BOUNDS.minZ, ROOM_BOUNDS.maxZ);

  return { px: goal.x, py: goal.y, pz: goal.z, tx: target.x, ty: target.y, tz: target.z };
}

function CameraRig({
  selected,
  registry,
  onMotion,
}: {
  selected: Station | null;
  registry: React.MutableRefObject<Map<StationKind, THREE.Object3D>>;
  onMotion: (moving: boolean) => void;
}) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const stateRef = useRef<CameraState>(overviewState());
  const lookRef = useRef(new THREE.Vector3(...ROOM_VIEW.lookAt));
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const readyRef = useRef(false);

  const apply = useCallback(() => {
    const s = stateRef.current;
    camera.position.set(s.px, s.py, s.pz);
    lookRef.current.set(s.tx, s.ty, s.tz);
    camera.lookAt(lookRef.current);
    camera.updateMatrixWorld();
    invalidate();
  }, [camera, invalidate]);

  useEffect(() => {
    const goal = computeGoal(selected, registry.current, camera, size.width, size.height);
    tweenRef.current?.kill();
    if (!readyRef.current) {
      readyRef.current = true;
      Object.assign(stateRef.current, goal);
      apply();
      onMotion(false);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    onMotion(true);
    tweenRef.current = gsap.to(stateRef.current, {
      ...goal,
      duration: reduced ? 0.01 : selected ? 1.15 : 0.95,
      ease: "power3.inOut",
      overwrite: true,
      onUpdate: apply,
      onComplete: () => {
        apply();
        onMotion(false);
      },
    });
    return () => {
      tweenRef.current?.kill();
    };
  }, [selected, registry, size.width, size.height, camera, apply, onMotion]);

  useEffect(() => {
    return () => {
      tweenRef.current?.kill();
    };
  }, []);
  return null;
}

/* ------------------------------------------------------------------ */
/* Environment, lights, quality and frame statistics                   */
/* ------------------------------------------------------------------ */
function StudioEnvironment() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    // Bright room probe built from emissive boxes (PMREM): window key on the left, warm lamp, cool ceiling fill.
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color("#e7e4de");
    const panel = (w: number, h: number, color: string, intensity: number, pos: [number, number, number]) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
      );
      mesh.position.set(...pos);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
    };
    panel(6, 5, "#fff6e6", 3.2, [-8, 2, -1]);
    panel(10, 4, "#ffffff", 1.5, [0, 8, 1]);
    panel(5, 4, "#eef3ff", 0.7, [6, 2, 6]);
    panel(12, 2, "#e9dfcf", 0.5, [0, -7, 1]);
    panel(2, 2, "#ffe8c4", 2.2, [5, 2, 0]);
    const env = pmrem.fromScene(envScene, 0.04).texture;
    scene.environment = env;
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.55;
    pmrem.dispose();
    envScene.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else (mesh.material as THREE.Material).dispose();
      }
    });
    envScene.clear();
    invalidate();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene, invalidate]);
  return null;
}

function SceneLights({ shadows, shadowMap, quality }: { shadows: boolean; shadowMap: number; quality: QualityMode }) {
  return (
    <>
      <hemisphereLight intensity={0.5} color="#ffffff" groundColor="#d6cfc3" />
      <ambientLight intensity={0.2} />
      {/* Key light: daylight entering through the window and wooden blinds */}
      <directionalLight
        position={[-6.5, 3.0, 0.2]}
        intensity={quality === "performance" ? 2.3 : 3.0}
        color="#fff2de"
        castShadow={shadows}
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      >
        <orthographicCamera attach="shadow-camera" args={[-7.5, 7.5, 7.5, -7.5, 0.1, 26]} />
      </directionalLight>
      {/* Soft cool fill from the open front of the room */}
      <directionalLight position={[3.5, 3.4, 5.6]} intensity={0.55} color="#eaf0ff" />
    </>
  );
}

interface PerfStats {
  fps: number;
  width: number;
  height: number;
  dpr: number;
}

function QualityController({
  quality,
  continuous,
  onStats,
}: {
  quality: QualityMode;
  continuous: boolean;
  onStats: (stats: PerfStats) => void;
}) {
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  const frames = useRef(0);
  const last = useRef(performance.now());
  const continuousRef = useRef(continuous);
  continuousRef.current = continuous;
  const onStatsRef = useRef(onStats);
  onStatsRef.current = onStats;

  // Report the actual drawing buffer after every quality or viewport change.
  useEffect(() => {
    frames.current = 0;
    last.current = performance.now();
    const timer = window.setTimeout(() => {
      onStatsRef.current({
        fps: 0,
        width: gl.domElement.width,
        height: gl.domElement.height,
        dpr: Number(gl.getPixelRatio().toFixed(2)),
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [quality, size.width, size.height, gl]);

  // Measure real frames per second while the scene renders continuously.
  useFrame(() => {
    frames.current += 1;
    const now = performance.now();
    const elapsed = now - last.current;
    if (elapsed < 1000) return;
    const running = continuousRef.current;
    const fps = running ? Math.round((frames.current * 1000) / elapsed) : 0;
    frames.current = 0;
    last.current = now;
    onStatsRef.current({
      fps,
      width: gl.domElement.width,
      height: gl.domElement.height,
      dpr: Number(gl.getPixelRatio().toFixed(2)),
    });
  });
  return null;
}

/** Signals the global page transition once the first Studio scene frame renders. */
function StudioReadySignal() {
  const fired = useRef(false);
  useFrame(() => {
    if (fired.current) return;
    fired.current = true;
    window.dispatchEvent(new Event("compass:destination-ready"));
  });
  return null;
}

function dprBounds(quality: QualityMode): { min: number; max: number } {
  const cssHeight = Math.max(1, window.innerHeight);
  if (quality === "ultra") {
    // Target a 2160-pixel-tall drawing buffer (up to 3.5x), which is native 4K at 2160p.
    return { min: 1.25, max: THREE.MathUtils.clamp(2160 / cssHeight, 2, 3.5) };
  }
  if (quality === "high") return { min: 1, max: THREE.MathUtils.clamp(window.devicePixelRatio || 1, 1.25, 2) };
  return { min: 0.7, max: 1 };
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function Studio() {
  const navigate = useNavigate();
  const { data, error, loading } = useAsyncStudio();
  const textures = useMemo(() => createStudioTextures(), []);
  const registry = useRef<Map<StationKind, THREE.Object3D>>(new Map());
  const mountedAt = useRef(performance.now());
  const [hovered, setHovered] = useState<StationKind | null>(null);
  const [selected, setSelected] = useState<Station | null>(null);
  const [quality, setQuality] = useState<QualityMode>("high");
  const [moving, setMoving] = useState(true);
  const [stats, setStats] = useState<PerfStats>({ fps: 0, width: 0, height: 0, dpr: 1 });
  const [webgl, setWebgl] = useState(true);
  const [loadMs, setLoadMs] = useState<number | null>(null);
  // Adaptive resolution scale: drops when frames run long, recovers when they are fast.
  const [adaptive, setAdaptive] = useState(1);
  const goodSeconds = useRef(0);

  useEffect(() => () => textures.dispose(), [textures]);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    setWebgl(Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl")));
  }, []);

  useEffect(() => {
    if (!data) return;
    setQuality(data.quality);
    if (data.last_object && STATION_BY_SLUG.has(data.last_object as StationKind)) {
      const station = STATION_BY_SLUG.get(data.last_object as StationKind)!;
      setSelected(station);
    }
  }, [data]);

  const selectStation = useCallback(
    (slug: StationKind) => {
      const station = STATION_BY_SLUG.get(slug);
      if (!station) return;
      setSelected(station);
      void api.patch("/students/me/studio", { last_object: slug, visited: true }).catch(() => undefined);
    },
    [],
  );

  const closeStation = useCallback(() => {
    setSelected(null);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function changeQuality(next: QualityMode) {
    setQuality(next);
    setAdaptive(1);
    goodSeconds.current = 0;
    void api.patch("/students/me/studio", { quality: next }).catch(() => undefined);
  }

  const handleMotion = useCallback((isMoving: boolean) => {
    setMoving(isMoving);
    if (!isMoving) setStats((previous) => ({ ...previous, fps: 0 }));
  }, []);

  const handleStats = useCallback(
    (next: PerfStats) => {
      setStats(next);
      if (next.fps <= 0) return;
      if (next.fps < 42) {
        goodSeconds.current = 0;
        setAdaptive((current) => Math.max(0.55, current * 0.85));
      } else if (next.fps >= 57) {
        goodSeconds.current += 1;
        if (goodSeconds.current >= 4) {
          goodSeconds.current = 0;
          setAdaptive((current) => Math.min(1, current * 1.1));
        }
      } else {
        goodSeconds.current = 0;
      }
    },
    [],
  );

  const shared: StudioShared = useMemo(
    () => ({
      hovered,
      onHover: setHovered,
      onSelect: (slug) => selectStation(slug),
      registry,
      quality,
    }),
    [hovered, selectStation, quality],
  );

  // Continuous frames only while the camera moves or an object is hovered; otherwise render on demand
  // so the GPU stays free for local AI inference while a panel is open.
  const continuous = moving || hovered !== null;
  const frameloop: "always" | "demand" = continuous ? "always" : "demand";
  const shadows = quality !== "performance";
  const shadowMap = quality === "ultra" ? 4096 : 2048;
  const bounds = dprBounds(quality);
  const pixelRatio = Math.min(bounds.max, Math.max(bounds.min, bounds.max * adaptive));

  return (
    <div className="studio">
      <div className="studio-title">
        <Link to="/" className="btn btn-ghost btn-sm">Exit Studio</Link>
        <div>
          <div style={{ color: "var(--ink)", fontWeight: 750, letterSpacing: "-0.02em", lineHeight: 1.1 }}>COMPASS Studio</div>
          <div style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>Your journey. Your space.</div>
        </div>
      </div>

      {loading && (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
          <Skeleton height={200} />
        </div>
      )}

      {!webgl && (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 24 }}>
          <div className="card" style={{ maxWidth: 520 }}>
            <h2>3D is not available on this device</h2>
            <p className="lede">WebGL is disabled. Every module is still available in the standard interface.</p>
            <Link to="/" className="btn btn-primary">Back to COMPASS</Link>
          </div>
        </div>
      )}

      {webgl && !loading && (
        <Canvas
          shadows="soft"
          dpr={pixelRatio}
          frameloop={frameloop}
          camera={{ position: ROOM_VIEW.position, fov: 46, near: 0.05, far: 60 }}
          gl={{ antialias: quality !== "performance", powerPreference: "high-performance", preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.02 }}
          onCreated={({ gl }) => {
            gl.shadowMap.type = quality === "ultra" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
            setLoadMs(Math.round(performance.now() - mountedAt.current));
          }}
          onPointerMissed={() => setSelected(null)}
        >
          <color attach="background" args={["#e9edf3"]} />
          <StudioEnvironment />
          <SceneLights shadows={shadows} shadowMap={shadowMap} quality={quality} />
          <Suspense fallback={null}>
            <StudioWorld shared={shared} data={data} textures={textures} shadows={shadows} />
          </Suspense>
          <CameraRig selected={selected} registry={registry} onMotion={handleMotion} />
          <QualityController quality={quality} continuous={frameloop === "always"} onStats={handleStats} />
          <StudioReadySignal />
        </Canvas>
      )}

      <div className="studio-hud" aria-label="Room stations">
        <div
          className="row"
          role="group"
          aria-label="Choose a station"
          style={{
            background: "rgba(255,255,255,0.94)",
            padding: "8px 12px",
            borderRadius: 999,
            border: "1px solid var(--line)",
            maxWidth: "94vw",
            overflowX: "auto",
            flexWrap: "nowrap",
            boxShadow: "var(--shadow-md)",
          }}
        >
          {STATIONS.map((station) => (
            <button
              key={station.slug}
              className={`btn btn-sm ${selected?.slug === station.slug ? "btn-primary" : "btn-ghost"}`}
              onClick={() => selectStation(station.slug)}
              title={station.feature}
            >
              {station.label}
            </button>
          ))}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          top: 16,
          right: selected ? 460 : 18,
          display: "flex",
          gap: 8,
          transition: "right var(--dur-med) var(--ease-out)",
          zIndex: 2,
        }}
      >
        <div
          className="row"
          title={`Drawing buffer ${stats.width}×${stats.height} px · DPR ${stats.dpr}${loadMs !== null ? ` · scene ready in ${loadMs} ms` : ""}`}
          aria-label={`Render status: ${stats.fps > 0 ? `${stats.fps} frames per second` : "idle, on-demand rendering"}, drawing buffer ${stats.width} by ${stats.height} pixels`}
          style={{
            background: "rgba(255,255,255,0.94)",
            padding: "6px 12px",
            borderRadius: 999,
            border: "1px solid var(--line)",
            fontSize: 11,
            color: "var(--muted)",
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
          }}
        >
          {stats.fps > 0 ? `${stats.fps} fps` : "idle"} · {stats.width}×{stats.height}
        </div>
        <select
          className="select"
          style={{ width: 152 }}
          aria-label="Visual quality"
          value={quality}
          onChange={(event) => changeQuality(event.target.value as QualityMode)}
        >
          <option value="performance">Performance</option>
          <option value="high">High</option>
          <option value="ultra">Ultra (4K target)</option>
        </select>
      </div>

      {selected && (
        <aside className="studio-panel" aria-label={`${selected.label} details`}>
          <div className="spread" style={{ marginBottom: 8 }}>
            <Badge tone="violet">{selected.feature}</Badge>
            <button className="btn btn-quiet btn-sm" onClick={closeStation}>
              Back to room
            </button>
          </div>
          <h2 style={{ marginBottom: 6 }}>{selected.label}</h2>
          <p className="lede" style={{ fontSize: "var(--text-sm)" }}>{selected.description}</p>

          <ErrorNote error={error} />

          {data && (
            <div className="stack" style={{ marginTop: 14 }}>
              <div className="card tight" style={{ boxShadow: "none" }}>
                <div className="stat-label">Student</div>
                <div style={{ fontWeight: 700 }}>{data.student.name}</div>
                <div className="meta">Semester {data.student.semester} · {data.target_role ?? "No target role"}</div>
              </div>

              {(selected.slug === "trophy" || selected.slug === "progress") && (
                <div>
                  <div className="stat-label">Verified skills</div>
                  {data.achievements.length === 0 ? (
                    <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>
                      No verified skill yet. A reviewed project or a faculty review adds the first one.
                    </p>
                  ) : (
                    <div className="stack">
                      {data.achievements.map((item) => (
                        <div key={item.skill}>
                          <div className="spread" style={{ fontSize: "var(--text-sm)" }}>
                            <span>{item.skill}</span>
                            <span style={{ color: "var(--muted)" }}>level {item.level}</span>
                          </div>
                          <Progress value={(item.level / 4) * 100} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(selected.slug === "showcase" || selected.slug === "bench") && (
                <div>
                  <div className="stat-label">Projects</div>
                  {data.projects.length === 0 ? (
                    <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>No project submitted yet.</p>
                  ) : (
                    <div className="list">
                      {data.projects.map((project) => (
                        <div className="list-item" key={project.title}>
                          <span style={{ fontSize: "var(--text-sm)" }}>{project.title}</span>
                          <Badge tone={project.status === "reviewed" ? "mint" : "sun"}>{project.status}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(selected.slug === "computer" || selected.slug === "folder" || selected.slug === "phone" || selected.slug === "calendar") && (
                <div>
                  <div className="stat-label">Live data</div>
                  <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>
                    {data.evidence_count} evidence record(s) · {data.achievements.length} verified skill(s). Studio objects read the same
                    database as the standard interface.
                  </p>
                </div>
              )}
            </div>
          )}

          <button className="btn btn-primary" style={{ width: "100%", marginTop: 16 }} onClick={() => navigate(selected.route)}>
            Open {selected.feature}
          </button>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)", marginTop: 12 }}>
            The monitor is a live study companion. Click it and type in the world, or open the full module here.
          </p>
        </aside>
      )}
    </div>
  );
}

function useAsyncStudio() {
  const [data, setData] = useState<StudioState | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get<StudioState>("/students/me/studio")
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause) => {
        if (active) setError(cause);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { data, error, loading };
}
