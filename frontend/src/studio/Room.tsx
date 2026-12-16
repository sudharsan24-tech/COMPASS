import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Html, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { STATION_BY_SLUG, type Station, type StationKind } from "./stations";
import type { StudioTextures } from "./textures";
import type { StudioState } from "../types";
import DesktopScreen from "./DesktopScreen";

export type QualityMode = "performance" | "high" | "ultra";

export interface StudioShared {
  hovered: StationKind | null;
  onHover: (slug: StationKind | null) => void;
  onSelect: (slug: StationKind) => void;
  registry: React.MutableRefObject<Map<StationKind, THREE.Object3D>>;
  quality: QualityMode;
}

/* ------------------------------------------------------------------ */
/* Interactive station wrapper                                         */
/* ------------------------------------------------------------------ */
export function Interactive({ station, shared, children }: { station: Station; shared: StudioShared; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const active = shared.hovered === station.slug;

  useEffect(() => {
    const object = group.current;
    if (!object) return;
    shared.registry.current.set(station.slug, object);
    return () => {
      shared.registry.current.delete(station.slug);
    };
  }, [station.slug, shared.registry]);

  useEffect(() => {
    const object = group.current;
    if (!object) return;
    object.position.y = station.position[1] + (active ? 0.018 : 0);
  }, [active, station.position]);

  const label: [number, number, number] = [
    station.anchor[0] + station.front[0] * 0.22,
    station.anchor[1] + 0.52,
    station.anchor[2] + station.front[2] * 0.22,
  ];

  return (
    <group
      ref={group}
      position={station.position}
      onPointerOver={(event) => {
        event.stopPropagation();
        shared.onHover(station.slug);
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        shared.onHover(null);
      }}
      onClick={(event) => {
        event.stopPropagation();
        shared.onSelect(station.slug);
      }}
    >
      {children}
      {active && (
        <Html center distanceFactor={10} position={label} zIndexRange={[40, 0]} style={{ pointerEvents: "none" }}>
          <div className="room-label" style={{ borderColor: station.colour }}>
            {station.label} · <span style={{ color: station.colour }}>Open</span>
          </div>
        </Html>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Room architecture (reference: bright home office, window on left)   */
/* ------------------------------------------------------------------ */
function skyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, "#e8f3ff");
  sky.addColorStop(0.55, "#f4f9ff");
  sky.addColorStop(1, "#dfeee0");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 512);
  // Soft foliage far outside the window.
  let seed = 9;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 90; i += 1) {
    const x = rand() * 512;
    const y = 250 + rand() * 262;
    const r = 24 + rand() * 60;
    ctx.fillStyle = `rgba(${90 + Math.round(rand() * 50)}, ${140 + Math.round(rand() * 55)}, ${100 + Math.round(rand() * 40)}, 0.28)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function RoomArchitecture({ t, shadows }: { t: StudioTextures; shadows: boolean }) {
  const sky = useMemo(() => skyTexture(), []);
  useEffect(() => () => sky.dispose(), [sky]);
  const slats = useMemo(() => Array.from({ length: 24 }, (_, index) => 1.03 + index * 0.097), []);
  return (
    <group>
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.5]} receiveShadow>
        <planeGeometry args={[10.6, 8.1]} />
        <meshStandardMaterial map={t.floor} roughness={0.55} metalness={0.05} />
      </mesh>
      {/* Ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 4.4, 0.5]}>
        <planeGeometry args={[10.6, 8.1]} />
        <meshStandardMaterial color="#f7f5f1" roughness={0.95} />
      </mesh>
      {/* Back wall */}
      <mesh position={[0, 2.2, -3.52]} receiveShadow>
        <boxGeometry args={[10.6, 4.4, 0.12]} />
        <meshStandardMaterial map={t.plaster} color="#fbfaf7" roughness={0.95} />
      </mesh>
      {/* Right wall */}
      <mesh position={[5.24, 2.2, 0.5]} receiveShadow>
        <boxGeometry args={[0.12, 4.4, 8.1]} />
        <meshStandardMaterial map={t.plaster} color="#f8f6f2" roughness={0.95} />
      </mesh>
      {/* Left wall: segments around the window opening (z -2.75..0.35, y 0.95..3.35) */}
      <mesh position={[-5.24, 0.475, -1.2]} receiveShadow castShadow>
        <boxGeometry args={[0.12, 0.95, 3.1]} />
        <meshStandardMaterial map={t.plaster} color="#fbfaf7" roughness={0.95} />
      </mesh>
      <mesh position={[-5.24, 3.875, -1.2]} receiveShadow castShadow>
        <boxGeometry args={[0.12, 1.05, 3.1]} />
        <meshStandardMaterial map={t.plaster} color="#fbfaf7" roughness={0.95} />
      </mesh>
      <mesh position={[-5.24, 2.2, -3.175]} receiveShadow castShadow>
        <boxGeometry args={[0.12, 4.4, 0.85]} />
        <meshStandardMaterial map={t.plaster} color="#fbfaf7" roughness={0.95} />
      </mesh>
      <mesh position={[-5.24, 2.2, 2.425]} receiveShadow castShadow>
        <boxGeometry args={[0.12, 4.4, 4.15]} />
        <meshStandardMaterial map={t.plaster} color="#fbfaf7" roughness={0.95} />
      </mesh>

      {/* Baseboards */}
      <mesh position={[0, 0.05, -3.45]}>
        <boxGeometry args={[10.4, 0.1, 0.03]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </mesh>
      <mesh position={[5.165, 0.05, 0.5]}>
        <boxGeometry args={[0.03, 0.1, 8.0]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </mesh>
      <mesh position={[-5.165, 0.05, 2.425]}>
        <boxGeometry args={[0.03, 0.1, 4.1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </mesh>

      {/* Window glass, frame and view */}
      <mesh position={[-5.32, 2.15, -1.2]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[3.1, 2.4]} />
        <meshPhysicalMaterial
          color="#eef6ff"
          transparent
          opacity={0.16}
          roughness={0.04}
          metalness={0}
          emissive="#d6e8ff"
          emissiveIntensity={0.4}
        />
      </mesh>
      <mesh position={[-6.4, 2.2, -1.2]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[7.5, 5.4]} />
        <meshBasicMaterial map={sky} toneMapped={false} />
      </mesh>
      <group>
        <mesh position={[-5.18, 3.36, -1.2]} castShadow>
          <boxGeometry args={[0.13, 0.08, 3.24]} />
          <meshStandardMaterial map={t.oak} roughness={0.55} />
        </mesh>
        <mesh position={[-5.15, 0.95, -1.2]} castShadow>
          <boxGeometry args={[0.17, 0.05, 3.26]} />
          <meshStandardMaterial map={t.oak} roughness={0.55} />
        </mesh>
        <mesh position={[-5.18, 2.15, -2.77]}>
          <boxGeometry args={[0.11, 2.46, 0.08]} />
          <meshStandardMaterial map={t.oak} roughness={0.55} />
        </mesh>
        <mesh position={[-5.18, 2.15, 0.37]}>
          <boxGeometry args={[0.11, 2.46, 0.08]} />
          <meshStandardMaterial map={t.oak} roughness={0.55} />
        </mesh>
        <mesh position={[-5.2, 2.15, -1.2]}>
          <boxGeometry args={[0.08, 2.4, 0.05]} />
          <meshStandardMaterial color="#f4f1ea" roughness={0.6} />
        </mesh>
        <mesh position={[-5.2, 2.2, -1.2]}>
          <boxGeometry args={[0.08, 0.05, 3.1]} />
          <meshStandardMaterial color="#f4f1ea" roughness={0.6} />
        </mesh>
      </group>

      {/* Wooden venetian blinds: slats cast the striped daylight */}
      <group>
        {slats.map((y, index) => (
          <mesh key={index} position={[-5.11, y, -1.2]} rotation={[0, 0, -0.5]} castShadow={shadows}>
            <boxGeometry args={[0.06, 0.012, 3.06]} />
            <meshStandardMaterial map={t.oakLight} roughness={0.6} />
          </mesh>
        ))}
        <mesh position={[-5.13, 3.31, -1.2]}>
          <boxGeometry args={[0.1, 0.1, 3.1]} />
          <meshStandardMaterial map={t.oak} roughness={0.55} />
        </mesh>
        <mesh position={[-5.08, 2.18, -2.1]}>
          <boxGeometry args={[0.02, 2.34, 0.035]} />
          <meshStandardMaterial color="#efe3cf" roughness={0.8} />
        </mesh>
        <mesh position={[-5.08, 2.18, -0.3]}>
          <boxGeometry args={[0.02, 2.34, 0.035]} />
          <meshStandardMaterial color="#efe3cf" roughness={0.8} />
        </mesh>
        <mesh position={[-5.04, 1.2, -0.85]} rotation={[0, 0, 0.15]}>
          <cylinderGeometry args={[0.008, 0.008, 1.5, 8]} />
          <meshStandardMaterial color="#d8c4a6" />
        </mesh>
      </group>

      {/* Wall clock */}
      <group position={[-3.6, 3.05, -3.43]}>
        <mesh>
          <circleGeometry args={[0.24, 40]} />
          <meshStandardMaterial color="#ffffff" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, -0.005]}>
          <torusGeometry args={[0.24, 0.012, 8, 40]} />
          <meshStandardMaterial color="#e3ded6" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.06, 0.006]}>
          <boxGeometry args={[0.012, 0.14, 0.006]} />
          <meshStandardMaterial color="#14213d" />
        </mesh>
        <mesh position={[0.05, -0.02, 0.006]} rotation={[0, 0, -1.2]}>
          <boxGeometry args={[0.012, 0.11, 0.006]} />
          <meshStandardMaterial color="#526078" />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* L-shaped oak desk with monitor, keyboard, mug and decor             */
/* ------------------------------------------------------------------ */
function StudyDesk({ t }: { t: StudioTextures }) {
  const oak = <meshStandardMaterial map={t.oak} roughness={0.55} metalness={0.02} />;
  return (
    <group>
      {/* Main run along the back wall (x -4.95..-0.4, z -3.36..-2.62) */}
      <RoundedBox args={[4.56, 0.055, 0.74]} radius={0.012} smoothness={3} position={[-2.675, 0.727, -2.99]} castShadow receiveShadow>
        {oak}
      </RoundedBox>
      {/* Return along the window wall (x -5.12..-4.4, z -3.36..0.35) */}
      <RoundedBox args={[0.72, 0.055, 3.72]} radius={0.012} smoothness={3} position={[-4.76, 0.727, -1.5]} castShadow receiveShadow>
        <meshStandardMaterial map={t.oak} roughness={0.55} metalness={0.02} />
      </RoundedBox>
      {/* Waterfall support panels */}
      <mesh position={[-0.47, 0.36, -2.99]} castShadow receiveShadow>
        <boxGeometry args={[0.055, 0.72, 0.7]} />
        <meshStandardMaterial map={t.oak} roughness={0.6} />
      </mesh>
      <mesh position={[-4.44, 0.36, 0.31]} castShadow receiveShadow>
        <boxGeometry args={[0.68, 0.72, 0.055]} />
        <meshStandardMaterial map={t.oak} roughness={0.6} />
      </mesh>
      {/* White drawer unit */}
      <RoundedBox args={[0.86, 0.68, 0.6]} radius={0.015} position={[-1.05, 0.36, -3.0]} castShadow receiveShadow>
        <meshStandardMaterial color="#f3f2ef" roughness={0.5} />
      </RoundedBox>
      {[0.5, 0.22].map((y) => (
        <group key={y}>
          <mesh position={[-1.05, y, -2.695]}>
            <boxGeometry args={[0.8, 0.25, 0.018]} />
            <meshStandardMaterial color="#fbfaf8" roughness={0.45} />
          </mesh>
          <mesh position={[-1.05, y + 0.07, -2.68]}>
            <boxGeometry args={[0.26, 0.016, 0.02]} />
            <meshStandardMaterial color="#c9ccd2" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Keyboard, mouse and desk mat */}
      <mesh position={[-2.45, 0.757, -2.68]} receiveShadow>
        <planeGeometry args={[0.74, 0.3]} />
        <meshStandardMaterial color="#3d4250" roughness={0.85} />
      </mesh>
      <RoundedBox args={[0.42, 0.016, 0.135]} radius={0.006} position={[-2.45, 0.766, -2.67]} castShadow>
        <meshStandardMaterial color="#eceef2" roughness={0.4} metalness={0.25} />
      </RoundedBox>
      <RoundedBox args={[0.06, 0.02, 0.105]} radius={0.02} position={[-2.14, 0.77, -2.66]} castShadow>
        <meshStandardMaterial color="#f4f5f7" roughness={0.35} />
      </RoundedBox>

      {/* Mug */}
      <mesh position={[-1.75, 0.8, -2.86]} castShadow>
        <cylinderGeometry args={[0.042, 0.038, 0.095, 24]} />
        <meshStandardMaterial color="#f7f4ef" roughness={0.35} />
      </mesh>
      {/* Book stack */}
      {[
        { y: 0.79, c: "#2c3a63", w: 0.3, r: 0.08 },
        { y: 0.835, c: "#d98b63", w: 0.27, r: -0.12 },
        { y: 0.875, c: "#e9e2d3", w: 0.24, r: 0.03 },
      ].map((book, index) => (
        <mesh key={index} position={[-3.55, book.y, -3.02]} rotation={[0, book.r, 0]} castShadow>
          <boxGeometry args={[book.w, 0.04, 0.21]} />
          <meshStandardMaterial color={book.c} roughness={0.75} />
        </mesh>
      ))}
      {/* Small desk plant */}
      <DeskPlant position={[-4.72, 0.755, -3.08]} />
    </group>
  );
}

function DeskPlant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.065, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.055, 0.13, 20]} />
        <meshStandardMaterial color="#f1eee9" roughness={0.6} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <mesh
          key={index}
          position={[Math.cos(index * 1.05) * 0.075, 0.19 + (index % 3) * 0.035, Math.sin(index * 1.05) * 0.075]}
          rotation={[Math.cos(index) * 0.6, index, Math.sin(index) * 0.6]}
          castShadow
        >
          <sphereGeometry args={[0.055, 12, 10]} />
          <meshStandardMaterial color={index % 2 ? "#2f8f6a" : "#3ca77d"} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function Monitor({ data }: { data: StudioState | null }) {
  return (
    <group>
      <RoundedBox args={[1.1, 0.655, 0.045]} radius={0.022} smoothness={3} position={[0, 0, -0.022]} castShadow>
        <meshStandardMaterial color="#15171d" roughness={0.35} metalness={0.5} />
      </RoundedBox>
      <mesh position={[0, 0, 0.0015]}>
        <planeGeometry args={[1.0, 0.5625]} />
        <meshStandardMaterial color="#ffffff" emissive="#eef2ff" emissiveIntensity={0.3} roughness={0.25} />
      </mesh>
      <mesh position={[0, -0.47, -0.06]} castShadow>
        <cylinderGeometry args={[0.03, 0.04, 0.27, 24]} />
        <meshStandardMaterial color="#c7cbd3" metalness={0.85} roughness={0.28} />
      </mesh>
      <RoundedBox args={[0.34, 0.016, 0.2]} radius={0.006} position={[0, -0.617, 0.02]} castShadow>
        <meshStandardMaterial color="#c7cbd3" metalness={0.85} roughness={0.28} />
      </RoundedBox>
      {/* 640×360 logical frame at distanceFactor 0.625 → 400/0.625 = 640 px per world metre */}
      <Html transform distanceFactor={0.625} position={[0, 0, 0.004]} zIndexRange={[20, 0]} style={{ pointerEvents: "auto" }}>
        <DesktopScreen data={data} />
      </Html>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* White upholstered office chair                                      */
/* ------------------------------------------------------------------ */
function Chair({ t }: { t: StudioTextures }) {
  const chrome = <meshStandardMaterial color="#d4d8df" metalness={0.92} roughness={0.22} />;
  const fabric = <meshStandardMaterial map={t.fabric} color="#f3f2ef" roughness={0.82} />;
  return (
    <group position={[-2.42, 0, -1.7]} rotation={[0, 0.14, 0]}>
      {/* 5-star base */}
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.045, 0.06, 16]} />
        {chrome}
      </mesh>
      {Array.from({ length: 5 }, (_, index) => {
        const angle = (index / 5) * Math.PI * 2;
        return (
          <group key={index} rotation={[0, angle, 0]}>
            <mesh position={[0.15, 0.055, 0]} rotation={[0, 0, -0.1]} castShadow>
              <boxGeometry args={[0.3, 0.028, 0.05]} />
              {chrome}
            </mesh>
            <mesh position={[0.29, 0.03, 0]} castShadow>
              <sphereGeometry args={[0.032, 12, 12]} />
              <meshStandardMaterial color="#1c1e24" roughness={0.6} />
            </mesh>
          </group>
        );
      })}
      {/* Gas lift */}
      <mesh position={[0, 0.29, 0]} castShadow>
        <cylinderGeometry args={[0.026, 0.024, 0.42, 16]} />
        {chrome}
      </mesh>
      {/* Seat */}
      <RoundedBox args={[0.52, 0.095, 0.5]} radius={0.045} smoothness={4} position={[0, 0.53, 0]} rotation={[0.05, 0, 0]} castShadow receiveShadow>
        {fabric}
      </RoundedBox>
      <mesh position={[0, 0.49, 0]} castShadow>
        <boxGeometry args={[0.46, 0.03, 0.44]} />
        {chrome}
      </mesh>
      {/* Backrest (chair faces -z toward the desk, so the back sits at +z) */}
      <RoundedBox args={[0.5, 0.6, 0.085]} radius={0.04} smoothness={4} position={[0, 0.88, 0.27]} rotation={[-0.14, 0, 0]} castShadow>
        <meshStandardMaterial map={t.fabric} color="#f6f5f2" roughness={0.82} />
      </RoundedBox>
      <mesh position={[0, 0.86, 0.33]} rotation={[-0.14, 0, 0]}>
        <boxGeometry args={[0.4, 0.5, 0.03]} />
        {chrome}
      </mesh>
      {/* Arm rests */}
      {[-0.29, 0.29].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.64, 0.04]} castShadow>
            <cylinderGeometry args={[0.016, 0.016, 0.22, 12]} />
            {chrome}
          </mesh>
          <RoundedBox args={[0.055, 0.03, 0.3]} radius={0.012} position={[x, 0.76, 0.02]} castShadow>
            <meshStandardMaterial color="#f1f0ed" roughness={0.6} />
          </RoundedBox>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Floating shelves = Curriculum station                               */
/* ------------------------------------------------------------------ */
function FloatingShelves() {
  const books = [
    { x: -0.52, y: 0.0, h: 0.22, w: 0.045, c: "#20305c" },
    { x: -0.46, y: 0.0, h: 0.2, w: 0.04, c: "#c9744c" },
    { x: -0.4, y: 0.0, h: 0.24, w: 0.05, c: "#e8e0cf" },
    { x: -0.34, y: 0.0, h: 0.19, w: 0.038, c: "#1f7a70" },
    { x: -0.28, y: 0.0, h: 0.22, w: 0.045, c: "#6a6f7c" },
  ];
  const shelfYs = [-0.62, 0.0, 0.62];
  return (
    <group>
      {shelfYs.map((y) => (
        <RoundedBox key={y} args={[1.46, 0.045, 0.27]} radius={0.012} smoothness={3} position={[0, y, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#fbfaf8" roughness={0.5} />
        </RoundedBox>
      ))}

      {/* Top shelf: vase, trailing plant, candle */}
      <group position={[0, 0.645, 0]}>
        <mesh position={[-0.48, 0.11, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.07, 0.22, 24]} />
          <meshStandardMaterial color="#eeeae3" roughness={0.4} />
        </mesh>
        <DeskPlant position={[-0.12, 0, 0]} />
        <mesh position={[0.3, 0.07, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 0.14, 20]} />
          <meshStandardMaterial color="#f3efe6" roughness={0.5} />
        </mesh>
        <mesh position={[0.52, 0.09, 0.02]} castShadow>
          <sphereGeometry args={[0.075, 20, 16]} />
          <meshStandardMaterial color="#c8a172" roughness={0.6} />
        </mesh>
      </group>

      {/* Middle shelf: book row, wooden knot ornament, small plant */}
      <group position={[0, 0.025, 0]}>
        {books.map((book, index) => (
          <mesh key={index} position={[book.x, book.h / 2, 0.01]} castShadow>
            <boxGeometry args={[book.w, book.h, 0.16]} />
            <meshStandardMaterial color={book.c} roughness={0.75} />
          </mesh>
        ))}
        <mesh position={[-0.16, 0.07, 0.0]} rotation={[0.4, 0.4, 0]} castShadow>
          <torusKnotGeometry args={[0.05, 0.02, 64, 10]} />
          <meshStandardMaterial color="#b9895b" roughness={0.55} />
        </mesh>
        <DeskPlant position={[0.32, 0, 0]} />
        <mesh position={[0.52, 0.06, 0.01]} castShadow>
          <boxGeometry args={[0.12, 0.12, 0.08]} />
          <meshStandardMaterial color="#d9d2c4" roughness={0.7} />
        </mesh>
      </group>

      {/* Bottom shelf: stacked books, bowl, small sculpture */}
      <group position={[0, -0.595, 0]}>
        <mesh position={[-0.44, 0.03, 0]} castShadow>
          <boxGeometry args={[0.28, 0.045, 0.2]} />
          <meshStandardMaterial color="#2a3763" roughness={0.75} />
        </mesh>
        <mesh position={[-0.44, 0.075, 0]} rotation={[0, 0.15, 0]} castShadow>
          <boxGeometry args={[0.26, 0.04, 0.19]} />
          <meshStandardMaterial color="#d38a62" roughness={0.75} />
        </mesh>
        <mesh position={[-0.1, 0.05, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.055, 0.09, 24]} />
          <meshStandardMaterial color="#e6e0d4" roughness={0.5} />
        </mesh>
        <DeskPlant position={[0.26, 0, 0]} />
        <mesh position={[0.52, 0.09, 0]} castShadow>
          <boxGeometry args={[0.1, 0.17, 0.1]} />
          <meshStandardMaterial color="#f2ede4" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Project shelf = Project showcase                                    */
/* ------------------------------------------------------------------ */
function ProjectShelf() {
  return (
    <group>
      <RoundedBox args={[0.88, 0.04, 0.24]} radius={0.01} smoothness={3} position={[0, 0, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#fbfaf8" roughness={0.5} />
      </RoundedBox>
      {[
        { x: -0.28, c: "#635BFF", h: 0.19 },
        { x: -0.08, c: "#14B8A6", h: 0.16 },
        { x: 0.12, c: "#FF805D", h: 0.2 },
      ].map((item) => (
        <group key={item.x} position={[item.x, 0.022 + item.h / 2, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.13, item.h, 0.09]} />
            <meshStandardMaterial color={item.c} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0, 0.047]}>
            <planeGeometry args={[0.08, 0.07]} />
            <meshStandardMaterial color="#ffffff" roughness={0.4} />
          </mesh>
        </group>
      ))}
      <DeskPlant position={[0.34, 0.02, 0]} />
      {/* Small framed project card */}
      <group position={[-0.28 + 0.0, 0.3, -0.02]}>
        <mesh castShadow>
          <boxGeometry args={[0.2, 0.15, 0.015]} />
          <meshStandardMaterial color="#f6f2e9" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0, 0.009]}>
          <planeGeometry args={[0.15, 0.1]} />
          <meshStandardMaterial color="#d9e3f8" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Notice board = Opportunities                                        */
/* ------------------------------------------------------------------ */
function NoticeBoard({ t }: { t: StudioTextures }) {
  const notes = [
    { p: [-0.28, 0.2, 0.03] as [number, number, number], c: "#fff2c4", r: 0.06, w: 0.26, h: 0.2 },
    { p: [0.22, 0.16, 0.03] as [number, number, number], c: "#d9f4ef", r: -0.07, w: 0.24, h: 0.18 },
    { p: [-0.06, -0.14, 0.03] as [number, number, number], c: "#ffe0d3", r: 0.03, w: 0.28, h: 0.2 },
    { p: [0.3, -0.19, 0.03] as [number, number, number], c: "#e5e1ff", r: 0.08, w: 0.2, h: 0.24 },
  ];
  return (
    <group>
      <RoundedBox args={[1.0, 0.8, 0.04]} radius={0.015} smoothness={3} position={[0, 0, 0]} castShadow>
        <meshStandardMaterial map={t.oak} roughness={0.55} />
      </RoundedBox>
      <mesh position={[0, 0, 0.023]}>
        <planeGeometry args={[0.9, 0.7]} />
        <meshStandardMaterial map={t.cork} roughness={0.9} />
      </mesh>
      {notes.map((note, index) => (
        <group key={index} position={note.p} rotation={[0, 0, note.r]}>
          <mesh position={[0, 0, 0]}>
            <planeGeometry args={[note.w, note.h]} />
            <meshStandardMaterial color={note.c} roughness={0.85} />
          </mesh>
          <mesh position={[0, note.h / 2 - 0.025, 0.006]}>
            <sphereGeometry args={[0.012, 10, 10]} />
            <meshStandardMaterial color="#c8322a" roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Calendar = Deadlines                                                */
/* ------------------------------------------------------------------ */
function CalendarBoard() {
  return (
    <group>
      <RoundedBox args={[0.58, 0.78, 0.03]} radius={0.012} smoothness={3} position={[0, 0, 0]} castShadow>
        <meshStandardMaterial color="#ffffff" roughness={0.5} />
      </RoundedBox>
      <mesh position={[0, 0.31, 0.018]}>
        <planeGeometry args={[0.58, 0.12]} />
        <meshStandardMaterial color="#ff805d" roughness={0.6} />
      </mesh>
      {Array.from({ length: 15 }, (_, index) => {
        const col = index % 5;
        const row = Math.floor(index / 5);
        return (
          <mesh key={index} position={[-0.2 + col * 0.1, 0.15 - row * 0.125, 0.017]}>
            <planeGeometry args={[0.075, 0.085]} />
            <meshStandardMaterial color={index === 3 || index === 11 ? "#14b8a6" : index === 7 ? "#ff805d" : "#e9eef6"} roughness={0.7} />
          </mesh>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Progress display = Analytics                                        */
/* ------------------------------------------------------------------ */
function ProgressDisplay({ achievements }: { achievements: StudioState["achievements"] }) {
  return (
    <group>
      <RoundedBox args={[0.82, 0.6, 0.04]} radius={0.016} smoothness={3} position={[0, 0, 0]} castShadow>
        <meshStandardMaterial color="#16213e" roughness={0.35} metalness={0.3} />
      </RoundedBox>
      <mesh position={[0, 0, 0.023]}>
        <planeGeometry args={[0.72, 0.5]} />
        <meshStandardMaterial color="#101a33" emissive="#1a2a55" emissiveIntensity={0.5} roughness={0.3} />
      </mesh>
      {Array.from({ length: 5 }, (_, index) => {
        const level = achievements[index]?.level ?? 0;
        const h = 0.03 + (Math.max(level, 0.15) / 4) * 0.28;
        return (
          <mesh key={index} position={[-0.24 + index * 0.12, -0.17 + h / 2, 0.028]}>
            <planeGeometry args={[0.07, h]} />
            <meshStandardMaterial
              color={level > 0 ? (index % 2 ? "#14b8a6" : "#635bff") : "#2b3a63"}
              emissive={level > 0 ? (index % 2 ? "#14b8a6" : "#635bff") : "#0f1730"}
              emissiveIntensity={level > 0 ? 0.6 : 0.2}
            />
          </mesh>
        );
      })}
      <mesh position={[-0.22, 0.19, 0.028]}>
        <planeGeometry args={[0.2, 0.025]} />
        <meshStandardMaterial color="#8fa0c8" emissive="#8fa0c8" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Vision board = Roadmap and gaps (right wall, faces -x)              */
/* ------------------------------------------------------------------ */
function VisionBoard({ t }: { t: StudioTextures }) {
  const nodes: { z: number; y: number; c: string }[] = [
    { z: -0.42, y: 0.26, c: "#ff805d" },
    { z: -0.12, y: 0.06, c: "#635bff" },
    { z: 0.18, y: 0.24, c: "#14b8a6" },
    { z: 0.42, y: -0.12, c: "#635bff" },
    { z: -0.34, y: -0.24, c: "#f5b83d" },
    { z: 0.04, y: -0.3, c: "#14b8a6" },
  ];
  const links: [number, number][] = [
    [0, 1],
    [1, 2],
    [1, 3],
    [0, 4],
    [4, 5],
    [5, 3],
  ];
  return (
    <group>
      <RoundedBox args={[0.045, 1.08, 1.42]} radius={0.015} smoothness={3} castShadow>
        <meshStandardMaterial map={t.oakLight} roughness={0.55} />
      </RoundedBox>
      <mesh position={[-0.024, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.28, 0.94]} />
        <meshStandardMaterial color="#f8f6f1" roughness={0.8} />
      </mesh>
      {/* Route links */}
      {links.map(([a, b], index) => {
        const na = nodes[a];
        const nb = nodes[b];
        const midZ = (na.z + nb.z) / 2;
        const midY = (na.y + nb.y) / 2;
        const length = Math.hypot(nb.z - na.z, nb.y - na.y);
        const angle = Math.atan2(nb.y - na.y, nb.z - na.z);
        return (
          <mesh key={index} position={[-0.027, midY, midZ]} rotation={[angle, -Math.PI / 2, 0]}>
            <planeGeometry args={[length, 0.012]} />
            <meshStandardMaterial color="#aab6cc" roughness={0.7} />
          </mesh>
        );
      })}
      {nodes.map((node, index) => (
        <mesh key={index} position={[-0.03, node.y, node.z]} rotation={[0, -Math.PI / 2, 0]}>
          <circleGeometry args={[0.05, 24]} />
          <meshStandardMaterial color={node.c} roughness={0.5} />
        </mesh>
      ))}
      {/* Header strip */}
      <mesh position={[-0.027, 0.38, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.9, 0.035]} />
        <meshStandardMaterial color="#14213d" roughness={0.6} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Trophy cabinet = Achievements (right wall, glass front faces -x)    */
/* ------------------------------------------------------------------ */
function Trophy({ position }: { position: [number, number, number] }) {
  const gold = <meshStandardMaterial color="#e9b949" metalness={1} roughness={0.18} envMapIntensity={1.4} />;
  return (
    <group position={position}>
      <mesh position={[0, 0.02, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.07, 0.04, 24]} />
        <meshStandardMaterial color="#2a2d36" roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.09, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.018, 0.1, 16]} />
        {gold}
      </mesh>
      <mesh position={[0, 0.19, 0]} castShadow>
        <cylinderGeometry args={[0.085, 0.03, 0.13, 24]} />
        {gold}
      </mesh>
      <mesh position={[0, 0.155, 0]} rotation={[0, 0, 0.2]}>
        <torusGeometry args={[0.07, 0.008, 8, 24]} />
        {gold}
      </mesh>
    </group>
  );
}

function TrophyCabinet({
  achievements,
  t,
  shadows,
}: {
  achievements: StudioState["achievements"];
  t: StudioTextures;
  shadows: boolean;
}) {
  const count = Math.min(4, achievements.length);
  const shelfY = [-0.5, 0.06, 0.62];
  const slots: [number, number, number][] = [
    [-0.02, shelfY[0], -0.28],
    [-0.02, shelfY[0], 0.02],
    [-0.02, shelfY[1], -0.2],
    [-0.02, shelfY[1], 0.14],
  ];
  return (
    <group>
      {/* Plinth and carcass */}
      <mesh position={[0, -1.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.12, 1.02]} />
        <meshStandardMaterial color="#1f2430" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0.2, 0.0, 0]} castShadow>
        <boxGeometry args={[0.03, 1.9, 1.0]} />
        <meshStandardMaterial map={t.oakLight} roughness={0.6} />
      </mesh>
      {[-0.49, 0.49].map((z) => (
        <mesh key={z} position={[0, 0, z]} castShadow>
          <boxGeometry args={[0.42, 1.9, 0.035]} />
          <meshStandardMaterial map={t.oakLight} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 0.96, 0]} castShadow>
        <boxGeometry args={[0.44, 0.06, 1.04]} />
        <meshStandardMaterial map={t.oakLight} roughness={0.6} />
      </mesh>
      {shelfY.map((y) => (
        <mesh key={y} position={[0, y - 0.012, 0]}>
          <boxGeometry args={[0.38, 0.025, 0.96]} />
          <meshStandardMaterial color="#f2ede4" roughness={0.55} />
        </mesh>
      ))}
      {/* Glass front */}
      <mesh position={[-0.21, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.96, 1.86]} />
        <meshPhysicalMaterial color="#eaf2ff" transparent opacity={0.2} roughness={0.05} metalness={0.1} clearcoat={1} />
      </mesh>
      {/* Gold trim */}
      <mesh position={[-0.215, 0, 0]}>
        <boxGeometry args={[0.02, 1.86, 0.02]} />
        <meshStandardMaterial color="#c9a45a" metalness={0.9} roughness={0.3} />
      </mesh>
      {slotTrophies(count).map((slot, index) => (
        <Trophy key={index} position={slots[slot]} />
      ))}
      {count === 0 && (
        <Html center distanceFactor={7} position={[-0.3, 0.2, 0]} style={{ pointerEvents: "none" }}>
          <div className="room-label">No verified skill yet</div>
        </Html>
      )}
      {shadows && <pointLight position={[-0.05, 0.9, 0]} intensity={2.2} distance={1.8} color="#fff0cf" />}
    </group>
  );
}

function slotTrophies(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index % 4);
}

/* ------------------------------------------------------------------ */
/* Profile frame = Professional profile (left wall, faces +x)          */
/* ------------------------------------------------------------------ */
function ProfileFrame({ t }: { t: StudioTextures }) {
  return (
    <group>
      <RoundedBox args={[0.045, 1.0, 0.8]} radius={0.015} smoothness={3} castShadow>
        <meshStandardMaterial map={t.oak} roughness={0.55} />
      </RoundedBox>
      <mesh position={[0.024, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.68, 0.88]} />
        <meshStandardMaterial color="#f4f6fb" emissive="#e6ecfa" emissiveIntensity={0.25} roughness={0.6} />
      </mesh>
      <mesh position={[0.03, 0.16, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.16, 32]} />
        <meshStandardMaterial color="#635bff" roughness={0.5} />
      </mesh>
      <mesh position={[0.03, -0.14, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.48, 0.05]} />
        <meshStandardMaterial color="#14213d" roughness={0.6} />
      </mesh>
      <mesh position={[0.03, -0.24, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.34, 0.035]} />
        <meshStandardMaterial color="#94a1b8" roughness={0.6} />
      </mesh>
      <mesh position={[0.03, -0.33, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.26, 0.03]} />
        <meshStandardMaterial color="#14b8a6" roughness={0.6} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Resume folder and interview phone (on the desk)                     */
/* ------------------------------------------------------------------ */
function FolderStation() {
  return (
    <group>
      <RoundedBox args={[0.42, 0.035, 0.3]} radius={0.008} position={[0, 0, 0]} castShadow>
        <meshStandardMaterial color="#635bff" roughness={0.55} />
      </RoundedBox>
      <mesh position={[0, 0.03, -0.08]} rotation={[-0.14, 0, 0]}>
        <boxGeometry args={[0.36, 0.012, 0.2]} />
        <meshStandardMaterial color="#f8f8ff" roughness={0.7} />
      </mesh>
      <mesh position={[0.03, 0.026, 0.02]} rotation={[0, 0.2, 0]}>
        <boxGeometry args={[0.3, 0.01, 0.2]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} />
      </mesh>
      <mesh position={[-0.1, 0.052, -0.08]} rotation={[-0.14, 0, 0]}>
        <planeGeometry args={[0.1, 0.018]} />
        <meshStandardMaterial color="#635bff" />
      </mesh>
    </group>
  );
}

function PhoneStation() {
  return (
    <group>
      <mesh position={[0, 0.005, 0]} castShadow>
        <cylinderGeometry args={[0.065, 0.075, 0.012, 24]} />
        <meshStandardMaterial color="#232733" roughness={0.4} metalness={0.4} />
      </mesh>
      <group position={[0, 0.13, -0.02]} rotation={[-0.35, 0.18, 0]}>
        <RoundedBox args={[0.085, 0.17, 0.012]} radius={0.012} smoothness={3} castShadow>
          <meshStandardMaterial color="#1b1e27" roughness={0.3} metalness={0.4} />
        </RoundedBox>
        <mesh position={[0, 0, 0.0075]}>
          <planeGeometry args={[0.07, 0.15]} />
          <meshStandardMaterial color="#e9edff" emissive="#cfd9ff" emissiveIntensity={0.65} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Project workbench = Projects and practical evidence                 */
/* ------------------------------------------------------------------ */
function Workbench({ t }: { t: StudioTextures }) {
  return (
    <group>
      <RoundedBox args={[1.46, 0.055, 0.72]} radius={0.012} smoothness={3} position={[0, 0, 0]} castShadow receiveShadow>
        <meshStandardMaterial map={t.oak} roughness={0.55} />
      </RoundedBox>
      {[
        [-0.66, -0.3],
        [0.66, -0.3],
        [-0.66, 0.3],
        [0.66, 0.3],
      ].map(([x, z], index) => (
        <mesh key={index} position={[x, -0.44, z]} castShadow>
          <boxGeometry args={[0.05, 0.88, 0.05]} />
          <meshStandardMaterial color="#2c3140" roughness={0.45} metalness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, -0.52, 0]} receiveShadow>
        <boxGeometry args={[1.34, 0.03, 0.6]} />
        <meshStandardMaterial map={t.oakLight} roughness={0.6} />
      </mesh>

      {/* Open laptop */}
      <group position={[-0.32, 0.03, 0.02]}>
        <RoundedBox args={[0.36, 0.016, 0.25]} radius={0.006} position={[0, 0.008, 0]} castShadow>
          <meshStandardMaterial color="#c9ced8" metalness={0.75} roughness={0.3} />
        </RoundedBox>
        <group position={[0, 0.02, -0.125]} rotation={[-0.32, 0, 0]}>
          <RoundedBox args={[0.36, 0.24, 0.012]} radius={0.006} position={[0, 0.12, 0]} castShadow>
            <meshStandardMaterial color="#c9ced8" metalness={0.75} roughness={0.3} />
          </RoundedBox>
          <mesh position={[0, 0.12, 0.0075]}>
            <planeGeometry args={[0.32, 0.2]} />
            <meshStandardMaterial color="#eef2ff" emissive="#cfd9ff" emissiveIntensity={0.7} roughness={0.3} />
          </mesh>
        </group>
      </group>

      {/* Notebook and pen */}
      <mesh position={[0.08, 0.035, 0.1]} rotation={[0, -0.22, 0]} castShadow>
        <boxGeometry args={[0.2, 0.022, 0.27]} />
        <meshStandardMaterial color="#14b8a6" roughness={0.6} />
      </mesh>
      <mesh position={[0.03, 0.05, 0.1]} rotation={[0, -0.5, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.17, 8]} />
        <meshStandardMaterial color="#1c1f27" roughness={0.4} />
      </mesh>

      {/* Small prototype rover */}
      <group position={[0.42, 0.035, -0.06]}>
        <RoundedBox args={[0.2, 0.075, 0.15]} radius={0.015} position={[0, 0.06, 0]} castShadow>
          <meshStandardMaterial color="#e9ecf2" roughness={0.45} />
        </RoundedBox>
        {[-0.07, 0.07].map((x) =>
          [-0.06, 0.06].map((z) => (
            <mesh key={`${x}-${z}`} position={[x, 0.035, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.035, 0.035, 0.03, 18]} />
              <meshStandardMaterial color="#22252d" roughness={0.7} />
            </mesh>
          )),
        )}
        <mesh position={[0, 0.12, 0.02]} castShadow>
          <sphereGeometry args={[0.028, 16, 12]} />
          <meshStandardMaterial color="#ff805d" emissive="#ff805d" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[0, 0.125, -0.04]}>
          <cylinderGeometry args={[0.018, 0.018, 0.015, 16]} />
          <meshStandardMaterial color="#635bff" />
        </mesh>
      </group>

      {/* Pen cup and succulent */}
      <mesh position={[0.62, 0.1, -0.2]} castShadow>
        <cylinderGeometry args={[0.045, 0.04, 0.13, 20]} />
        <meshStandardMaterial color="#f2efe9" roughness={0.5} />
      </mesh>
      {[-0.02, 0.01, 0.03].map((offset, index) => (
        <mesh key={index} position={[0.62 + offset, 0.2, -0.2 + offset * 0.6]} rotation={[offset * 3, 0, offset * 2]}>
          <cylinderGeometry args={[0.005, 0.005, 0.15, 8]} />
          <meshStandardMaterial color={["#635bff", "#14213d", "#ff805d"][index]} />
        </mesh>
      ))}
      <DeskPlant position={[-0.62, 0.03, 0.16]} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Daybed, floor lamp, rug, floor plant (from the reference photo)     */
/* ------------------------------------------------------------------ */
function Daybed({ t }: { t: StudioTextures }) {
  return (
    <group position={[4.77, 0, 1.9]}>
      <RoundedBox args={[0.68, 0.34, 2.7]} radius={0.02} smoothness={3} position={[0, 0.19, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#f7f6f3" roughness={0.5} />
      </RoundedBox>
      {[-0.68, 0.68].map((z) => (
        <group key={z}>
          <mesh position={[-0.345, 0.19, z]}>
            <boxGeometry args={[0.015, 0.2, 1.24]} />
            <meshStandardMaterial color="#efede9" roughness={0.5} />
          </mesh>
          <mesh position={[-0.355, 0.2, z]}>
            <boxGeometry args={[0.012, 0.016, 0.3]} />
            <meshStandardMaterial color="#c4c8cf" metalness={0.7} roughness={0.3} />
          </mesh>
        </group>
      ))}
      <RoundedBox args={[0.66, 0.14, 2.64]} radius={0.05} smoothness={4} position={[0, 0.43, 0]} castShadow receiveShadow>
        <meshStandardMaterial map={t.fabric} color="#9aa1aa" roughness={0.9} />
      </RoundedBox>
      {/* Pillows leaning on the wall */}
      <RoundedBox args={[0.16, 0.44, 0.52]} radius={0.05} smoothness={4} position={[0.22, 0.68, 1.02]} rotation={[0, 0, -0.26]} castShadow>
        <meshStandardMaterial map={t.fabric} color="#c9ccd2" roughness={0.9} />
      </RoundedBox>
      <RoundedBox args={[0.15, 0.42, 0.5]} radius={0.05} smoothness={4} position={[0.22, 0.66, 0.44]} rotation={[0, 0, -0.24]} castShadow>
        <meshStandardMaterial map={t.fabric} color="#8e949d" roughness={0.9} />
      </RoundedBox>
      <RoundedBox args={[0.15, 0.36, 0.46]} radius={0.05} smoothness={4} position={[0.22, 0.63, -0.5]} rotation={[0.1, 0, -0.22]} castShadow>
        <meshStandardMaterial map={t.fabric} color="#7f858f" roughness={0.9} />
      </RoundedBox>
    </group>
  );
}

function FloorLamp({ shadows }: { shadows: boolean }) {
  return (
    <group position={[4.52, 0, 0.14]}>
      <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.14, 0.15, 0.03, 28]} />
        <meshStandardMaterial color="#c9a45a" metalness={0.85} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.88, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.014, 1.72, 16]} />
        <meshStandardMaterial color="#c9a45a" metalness={0.85} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.82, 0]} castShadow>
        <cylinderGeometry args={[0.19, 0.23, 0.34, 32, 1, true]} />
        <meshStandardMaterial color="#f4efe4" emissive="#ffe9c4" emissiveIntensity={0.55} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.72, 0]}>
        <sphereGeometry args={[0.05, 14, 12]} />
        <meshStandardMaterial color="#fff4dd" emissive="#ffe7bd" emissiveIntensity={1.4} />
      </mesh>
      {shadows && <pointLight position={[0, 1.78, 0]} intensity={4.5} distance={4.5} decay={2} color="#ffe2b8" />}
    </group>
  );
}

function Rug({ t }: { t: StudioTextures }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.7, 0.006, -1.05]} receiveShadow>
      <planeGeometry args={[4.6, 3.2]} />
      <meshStandardMaterial map={t.rug} roughness={1} metalness={0} />
    </mesh>
  );
}

function FloorPlant() {
  return (
    <group position={[-4.55, 0, 1.55]}>
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.16, 0.48, 24]} />
        <meshStandardMaterial color="#ddd6cb" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.475, 0]}>
        <cylinderGeometry args={[0.185, 0.185, 0.02, 24]} />
        <meshStandardMaterial color="#5b4a3a" roughness={1} />
      </mesh>
      {[0, 1, 2, 3, 4, 5, 6].map((index) => (
        <mesh
          key={index}
          position={[Math.cos(index * 0.9) * 0.16, 0.82 + (index % 3) * 0.14, Math.sin(index * 0.9) * 0.16]}
          rotation={[Math.cos(index) * 0.5, index, Math.sin(index) * 0.5]}
          scale={[0.5, 1.25, 0.5]}
          castShadow
        >
          <sphereGeometry args={[0.16, 14, 12]} />
          <meshStandardMaterial color={index % 2 ? "#2e8a66" : "#3da67c"} roughness={0.75} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* World                                                               */
/* ------------------------------------------------------------------ */
export function StudioWorld({
  shared,
  data,
  textures,
  shadows,
}: {
  shared: StudioShared;
  data: StudioState | null;
  textures: StudioTextures;
  shadows: boolean;
}) {
  const station = (slug: StationKind) => STATION_BY_SLUG.get(slug)!;
  return (
    <>
      <RoomArchitecture t={textures} shadows={shadows} />
      <StudyDesk t={textures} />
      <Chair t={textures} />
      <Daybed t={textures} />
      <FloorLamp shadows={shadows} />
      <Rug t={textures} />
      <FloorPlant />

      <Interactive station={station("computer")} shared={shared}>
        <Monitor data={data} />
      </Interactive>
      <Interactive station={station("folder")} shared={shared}>
        <FolderStation />
      </Interactive>
      <Interactive station={station("phone")} shared={shared}>
        <PhoneStation />
      </Interactive>
      <Interactive station={station("bookshelf")} shared={shared}>
        <FloatingShelves />
      </Interactive>
      <Interactive station={station("showcase")} shared={shared}>
        <ProjectShelf />
      </Interactive>
      <Interactive station={station("noticeboard")} shared={shared}>
        <NoticeBoard t={textures} />
      </Interactive>
      <Interactive station={station("calendar")} shared={shared}>
        <CalendarBoard />
      </Interactive>
      <Interactive station={station("progress")} shared={shared}>
        <ProgressDisplay achievements={data?.achievements ?? []} />
      </Interactive>
      <Interactive station={station("vision")} shared={shared}>
        <VisionBoard t={textures} />
      </Interactive>
      <Interactive station={station("trophy")} shared={shared}>
        <TrophyCabinet achievements={data?.achievements ?? []} t={textures} shadows={shadows} />
      </Interactive>
      <Interactive station={station("frame")} shared={shared}>
        <ProfileFrame t={textures} />
      </Interactive>
      <Interactive station={station("bench")} shared={shared}>
        <Workbench t={textures} />
      </Interactive>
    </>
  );
}
