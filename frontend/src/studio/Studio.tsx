import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { api } from "../services/api";
import { Badge, ErrorNote, Progress, Skeleton } from "../components/ui";
import type { StudioState } from "../types";
import { STATIONS, STATION_BY_SLUG, type Station, type StationKind } from "./stations";

/* ------------------------------------------------------------------ */
/* Shared interactive wrapper                                         */
/* ------------------------------------------------------------------ */
function Interactive({
  station,
  hovered,
  onHover,
  onSelect,
  children,
}: {
  station: Station;
  hovered: StationKind | null;
  onHover: (slug: StationKind | null) => void;
  onSelect: (slug: StationKind) => void;
  children: React.ReactNode;
}) {
  const active = hovered === station.slug;
  const group = useRef<THREE.Group>(null);
  const [float, setFloat] = useState(0);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const tick = () => {
      setFloat(Math.sin(Date.now() / 220) * 0.012);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);

  return (
    <group
      ref={group}
      position={[station.position[0], station.position[1] + (active ? 0.02 + float : 0), station.position[2]]}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHover(station.slug);
      }}
      onPointerOut={() => onHover(null)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(station.slug);
      }}
    >
      {children}
      {active && (
        <Html center distanceFactor={8} position={[0, 0.62, 0]} zIndexRange={[20, 0]}>
          <div className="room-label" style={{ borderColor: station.colour }}>
            {station.label} · <span style={{ color: station.colour }}>Open</span>
          </div>
        </Html>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Room shell                                                         */
/* ------------------------------------------------------------------ */
function Room() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.6]} receiveShadow>
        <planeGeometry args={[16, 14]} />
        <meshStandardMaterial color="#e9e3d8" roughness={0.85} metalness={0.02} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0.5]} receiveShadow>
        <planeGeometry args={[6.4, 4.2]} />
        <meshStandardMaterial color="#cfe9e2" roughness={1} />
      </mesh>
      <mesh position={[0, 2.3, -3.45]} receiveShadow>
        <boxGeometry args={[10.4, 4.6, 0.16]} />
        <meshStandardMaterial color="#f6f2ea" roughness={0.95} />
      </mesh>
      <mesh position={[-5.1, 2.3, 0.2]} receiveShadow>
        <boxGeometry args={[0.16, 4.6, 7.4]} />
        <meshStandardMaterial color="#f1ece2" roughness={0.95} />
      </mesh>
      {/* Window with warm daylight */}
      <group position={[0, 2.45, -3.35]}>
        <mesh>
          <boxGeometry args={[3.5, 2.05, 0.06]} />
          <meshStandardMaterial color="#bcd8f2" emissive="#dbeafe" emissiveIntensity={0.45} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.05]}>
          <boxGeometry args={[0.07, 2.05, 0.05]} />
          <meshStandardMaterial color="#fff" />
        </mesh>
        <mesh position={[0, 0, 0.05]}>
          <boxGeometry args={[3.5, 0.07, 0.05]} />
          <meshStandardMaterial color="#fff" />
        </mesh>
      </group>
      {/* Baseboards */}
      <mesh position={[0, 0.09, -3.3]}>
        <boxGeometry args={[10.2, 0.18, 0.06]} />
        <meshStandardMaterial color="#e6dfd2" />
      </mesh>
      {/* Plant */}
      <group position={[-4.1, 0, 2.6]}>
        <mesh position={[0, 0.24, 0]} castShadow>
          <cylinderGeometry args={[0.26, 0.2, 0.48, 18]} />
          <meshStandardMaterial color="#d8c4ab" />
        </mesh>
        {[0, 1, 2, 3, 4].map((index) => (
          <mesh key={index} position={[Math.cos(index) * 0.12, 0.62 + index * 0.12, Math.sin(index) * 0.1]} castShadow>
            <sphereGeometry args={[0.2 - index * 0.02, 12, 10]} />
            <meshStandardMaterial color={index % 2 ? "#2f9e7e" : "#38b48d"} roughness={0.8} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Furniture                                                          */
/* ------------------------------------------------------------------ */
function Chair() {
  return (
    <group position={[0, 0, 0.55]} rotation={[0, 0.12, 0]}>
      <RoundedBox args={[0.62, 0.09, 0.58]} radius={0.04} position={[0, 0.46, 0]} castShadow>
        <meshStandardMaterial color="#4b44d6" roughness={0.65} />
      </RoundedBox>
      <RoundedBox args={[0.6, 0.62, 0.08]} radius={0.04} position={[0, 0.78, 0.26]} rotation={[-0.12, 0, 0]} castShadow>
        <meshStandardMaterial color="#5b53e8" roughness={0.65} />
      </RoundedBox>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.44, 12]} />
        <meshStandardMaterial color="#2b3350" metalness={0.4} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.03, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.04, 20]} />
        <meshStandardMaterial color="#2b3350" metalness={0.4} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Desk() {
  return (
    <group position={[0, 0, -1.05]}>
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 0.07, 1.15]} />
        <meshStandardMaterial color="#c79a6b" roughness={0.6} />
      </mesh>
      {[[-1.15, -0.45], [1.15, -0.45], [-1.15, 0.45], [1.15, 0.45]].map(([x, z], index) => (
        <mesh key={index} position={[x, 0.37, z]} castShadow>
          <boxGeometry args={[0.07, 0.74, 0.07]} />
          <meshStandardMaterial color="#3f3a52" roughness={0.5} metalness={0.3} />
        </mesh>
      ))}
      <RoundedBox args={[1.1, 0.06, 0.55]} radius={0.03} position={[0, 0.02, 0.95]} castShadow>
        <meshStandardMaterial color="#635BFF" roughness={0.7} />
      </RoundedBox>
      <mesh position={[0, 0.24, 1.14]}>
        <boxGeometry args={[1.0, 0.44, 0.07]} />
        <meshStandardMaterial color="#4b44d6" roughness={0.7} />
      </mesh>
    </group>
  );
}

function Monitor({ data }: { data: StudioState | null }) {
  return (
    <group position={[0, 0.79, -1.18]}>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[0.36, 0.03, 0.22]} />
        <meshStandardMaterial color="#2a2a3a" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.3, -0.02]} castShadow>
        <boxGeometry args={[0.1, 0.3, 0.08]} />
        <meshStandardMaterial color="#33334a" metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <boxGeometry args={[1.06, 0.62, 0.05]} />
        <meshStandardMaterial color="#1b1b2b" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.62, 0.031]}>
        <planeGeometry args={[1.0, 0.56]} />
        <meshStandardMaterial color="#eef2ff" emissive="#dbe4ff" emissiveIntensity={0.55} />
      </mesh>
      <Html transform distanceFactor={2.4} position={[0, 0.62, 0.05]} style={{ pointerEvents: "none" }}>
        <div style={{ width: 220, padding: 10, fontFamily: "Segoe UI, sans-serif", color: "#172554" }}>
          <div style={{ fontSize: 9, letterSpacing: 2, color: "#635BFF", fontWeight: 700 }}>COMPASS</div>
          <div style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>{data?.student.name.split(" ")[0] ?? "Student"}'s route</div>
          <div style={{ fontSize: 9, color: "#5b6480", marginTop: 2 }}>Semester {data?.student.semester ?? "—"} · {data?.target_role ?? "No target role"}</div>
          <div style={{ height: 5, background: "#dfe4f3", borderRadius: 9, marginTop: 8 }}>
            <div style={{ height: 5, width: `${Math.min(100, (data?.achievements.length ?? 0) * 12)}%`, background: "#635BFF", borderRadius: 9 }} />
          </div>
          <div style={{ fontSize: 8, color: "#5b6480", marginTop: 6 }}>{data?.evidence_count ?? 0} evidence records · {data?.achievements.length ?? 0} verified skills</div>
        </div>
      </Html>
    </group>
  );
}

function Bookshelf() {
  const books = useMemo(
    () =>
      Array.from({ length: 26 }, (_, index) => ({
        height: 0.34 + ((index * 37) % 16) / 100,
        colour: ["#635BFF", "#FF804A", "#20CDB0", "#FFD54A", "#2f3e77"][index % 5],
        offset: (index % 6) * 0.115,
      })),
    [],
  );
  return (
    <group>
      <mesh position={[0, 1.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 2.3, 1.7]} />
        <meshStandardMaterial color="#d9c3a5" roughness={0.8} />
      </mesh>
      {[0.35, 0.95, 1.55, 2.1].map((y, shelf) => (
        <group key={y}>
          <mesh position={[0, y, 0]}>
            <boxGeometry args={[1.02, 0.05, 1.58]} />
            <meshStandardMaterial color="#b89a76" />
          </mesh>
          {books.slice(shelf * 6, shelf * 6 + 6).map((book, index) => (
            <mesh key={index} position={[-0.09, y + 0.06 + book.height / 2, -0.62 + book.offset]} castShadow>
              <boxGeometry args={[0.8, book.height, 0.09]} />
              <meshStandardMaterial color={book.colour} roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function NoticeBoard() {
  return (
    <group>
      <mesh position={[0, 0, 0]} castShadow>
        <boxGeometry args={[1.55, 1.1, 0.06]} />
        <meshStandardMaterial color="#c9a87c" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0, 0.04]}>
        <planeGeometry args={[1.42, 0.98]} />
        <meshStandardMaterial color="#f6efe2" />
      </mesh>
      {[
        { p: [-0.4, 0.24, 0.06] as [number, number, number], c: "#FFD54A", r: 0.05 },
        { p: [0.34, 0.16, 0.06] as [number, number, number], c: "#20CDB0", r: -0.07 },
        { p: [-0.1, -0.2, 0.06] as [number, number, number], c: "#FF804A", r: 0.03 },
        { p: [0.52, -0.25, 0.06] as [number, number, number], c: "#635BFF", r: 0.09 },
      ].map((note, index) => (
        <mesh key={index} position={note.p} rotation={[0, 0, note.r]}>
          <planeGeometry args={[0.36, 0.26]} />
          <meshStandardMaterial color={note.c} />
        </mesh>
      ))}
    </group>
  );
}

function TrophyCabinet({ achievements }: { achievements: StudioState["achievements"] }) {
  const count = Math.min(4, achievements.length);
  return (
    <group>
      <RoundedBox args={[1.15, 1.85, 0.5]} radius={0.05} castShadow>
        <meshPhysicalMaterial color="#e8eef8" transparent opacity={0.45} roughness={0.1} metalness={0.1} />
      </RoundedBox>
      <mesh position={[0, -0.94, 0]}>
        <boxGeometry args={[1.15, 0.08, 0.5]} />
        <meshStandardMaterial color="#3f3a52" />
      </mesh>
      {[0.3, -0.2, -0.7].map((y) => (
        <mesh key={y} position={[0, y - 0.02, 0]}>
          <boxGeometry args={[1.1, 0.04, 0.46]} />
          <meshStandardMaterial color="#cfd8e8" />
        </mesh>
      ))}
      {Array.from({ length: count }, (_, index) => (
        <group key={index} position={[-0.36 + index * 0.24, index < 2 ? 0.5 : -0.42, 0]}>
          <mesh position={[0, 0.11, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.05, 0.12, 12]} />
            <meshStandardMaterial color="#FFD54A" metalness={0.8} roughness={0.25} emissive="#8a6b00" emissiveIntensity={0.2} />
          </mesh>
          <mesh position={[0, 0.21, 0]} castShadow>
            <sphereGeometry args={[0.07, 14, 12]} />
            <meshStandardMaterial color="#FFD54A" metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      ))}
      {count === 0 && (
        <Html center distanceFactor={7} position={[0, 0.2, 0.4]}>
          <div className="room-label">No verified skill yet</div>
        </Html>
      )}
    </group>
  );
}

function FolderStation() {
  return (
    <group>
      <mesh castShadow position={[0, 0.02, 0]}>
        <boxGeometry args={[0.4, 0.05, 0.3]} />
        <meshStandardMaterial color="#635BFF" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.07, -0.11]} rotation={[-0.2, 0, 0]}>
        <boxGeometry args={[0.34, 0.01, 0.2]} />
        <meshStandardMaterial color="#f6f6ff" />
      </mesh>
      <mesh position={[0, 0.09, -0.11]} rotation={[-0.1, 0, 0]}>
        <boxGeometry args={[0.32, 0.01, 0.18]} />
        <meshStandardMaterial color="#fff" />
      </mesh>
    </group>
  );
}

function LabBench() {
  return (
    <group>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.08, 0.85]} />
        <meshStandardMaterial color="#d7dee9" roughness={0.5} metalness={0.15} />
      </mesh>
      {[[-0.65, -0.32], [0.65, -0.32], [-0.65, 0.32], [0.65, 0.32]].map(([x, z], index) => (
        <mesh key={index} position={[x, 0.2, z]} castShadow>
          <boxGeometry args={[0.06, 0.42, 0.06]} />
          <meshStandardMaterial color="#8b93a8" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[-0.25, 0.53, 0]} castShadow>
        <boxGeometry args={[0.45, 0.14, 0.32]} />
        <meshStandardMaterial color="#14B8A0" roughness={0.5} />
      </mesh>
      <mesh position={[0.3, 0.56, 0.05]} castShadow>
        <cylinderGeometry args={[0.09, 0.09, 0.2, 16]} />
        <meshStandardMaterial color="#fff" roughness={0.3} />
      </mesh>
      <mesh position={[0.3, 0.67, 0.05]}>
        <sphereGeometry args={[0.06, 12, 10]} />
        <meshStandardMaterial color="#FF804A" emissive="#FF804A" emissiveIntensity={0.35} />
      </mesh>
    </group>
  );
}

function VisionBoard() {
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[0.08, 1.3, 1.75]} />
        <meshStandardMaterial color="#e3d9c8" />
      </mesh>
      {[
        { y: 0.34, c: "#20CDB0", w: 1.2 },
        { y: 0.02, c: "#635BFF", w: 1.45 },
        { y: -0.3, c: "#FF804A", w: 0.9 },
        { y: -0.55, c: "#FFD54A", w: 1.2 },
      ].map((bar) => (
        <mesh key={bar.y} position={[0.05, bar.y, 0]}>
          <planeGeometry args={[bar.w, 0.16]} />
          <meshStandardMaterial color={bar.c} />
        </mesh>
      ))}
      <mesh position={[0.06, 0.52, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[0.13, 0.3, 14]} />
        <meshStandardMaterial color="#172554" />
      </mesh>
    </group>
  );
}

function PhoneStation() {
  return (
    <group>
      <RoundedBox args={[0.34, 0.05, 0.22]} radius={0.02} castShadow>
        <meshStandardMaterial color="#2b3350" roughness={0.4} />
      </RoundedBox>
      <RoundedBox args={[0.3, 0.06, 0.14]} radius={0.03} position={[0, 0.06, -0.02]} rotation={[0, 0.2, 0]} castShadow>
        <meshStandardMaterial color="#404a6b" roughness={0.35} />
      </RoundedBox>
      <mesh position={[0.16, 0.05, 0.06]} rotation={[0.4, 0, -0.4]}>
        <cylinderGeometry args={[0.02, 0.02, 0.3, 10]} />
        <meshStandardMaterial color="#2b3350" />
      </mesh>
    </group>
  );
}

function CalendarStation() {
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[0.95, 0.72, 0.05]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, 0.3, 0.03]}>
        <planeGeometry args={[0.95, 0.14]} />
        <meshStandardMaterial color="#FF804A" />
      </mesh>
      {Array.from({ length: 12 }, (_, index) => (
        <mesh key={index} position={[-0.3 + (index % 4) * 0.2, 0.08 - Math.floor(index / 4) * 0.2, 0.03]}>
          <planeGeometry args={[0.13, 0.11]} />
          <meshStandardMaterial color={index % 3 === 0 ? "#20CDB0" : "#e8ecf6"} />
        </mesh>
      ))}
    </group>
  );
}

function ProfileFrame() {
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[0.86, 0.98, 0.05]} />
        <meshStandardMaterial color="#c9a87c" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.035]}>
        <planeGeometry args={[0.74, 0.86]} />
        <meshStandardMaterial color="#eef2ff" emissive="#dfe6ff" emissiveIntensity={0.2} />
      </mesh>
      <mesh position={[0, 0.16, 0.045]}>
        <circleGeometry args={[0.16, 24]} />
        <meshStandardMaterial color="#635BFF" />
      </mesh>
      <mesh position={[0, -0.18, 0.045]}>
        <planeGeometry args={[0.5, 0.05]} />
        <meshStandardMaterial color="#172554" />
      </mesh>
      <mesh position={[0, -0.28, 0.045]}>
        <planeGeometry args={[0.36, 0.04]} />
        <meshStandardMaterial color="#8b93a8" />
      </mesh>
    </group>
  );
}

function ProjectShelf() {
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[1.5, 0.06, 0.42]} />
        <meshStandardMaterial color="#c9a87c" />
      </mesh>
      {[
        { x: -0.45, c: "#635BFF" },
        { x: -0.05, c: "#20CDB0" },
        { x: 0.35, c: "#FF804A" },
      ].map((item) => (
        <mesh key={item.x} position={[item.x, 0.1, 0]} castShadow>
          <boxGeometry args={[0.16, 0.18, 0.3]} />
          <meshStandardMaterial color={item.c} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function ProgressDisplay({ achievements }: { achievements: StudioState["achievements"] }) {
  const bars = Array.from({ length: 5 }, (_, index) => {
    const item = achievements[index];
    return { level: item?.level ?? 0, colour: item ? "#20CDB0" : "#dfe4f3" };
  });
  return (
    <group>
      <RoundedBox args={[1.35, 0.95, 0.07]} radius={0.04} castShadow>
        <meshStandardMaterial color="#172554" />
      </RoundedBox>
      <mesh position={[0, 0, 0.045]}>
        <planeGeometry args={[1.2, 0.8]} />
        <meshStandardMaterial color="#101a3d" emissive="#1b2a5c" emissiveIntensity={0.35} />
      </mesh>
      {bars.map((bar, index) => (
        <mesh key={index} position={[-0.42 + index * 0.21, -0.22 + (bar.level / 4) * 0.19, 0.06]}>
          <planeGeometry args={[0.12, 0.04 + (bar.level / 4) * 0.38]} />
          <meshStandardMaterial color={bar.colour} emissive={bar.colour} emissiveIntensity={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function Hitbox({ size = [1.2, 0.9, 0.7] as [number, number, number] }) {
  return (
    <mesh visible={false}>
      <boxGeometry args={size} />
      <meshBasicMaterial transparent opacity={0} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Camera focus                                                       */
/* ------------------------------------------------------------------ */
function CameraRig({ target, reset }: { target: [number, number, number] | null; reset: number }) {
  const { camera } = useThree();
  const goal = useRef(new THREE.Vector3(6.1, 3.9, 7.5));
  const look = useRef(new THREE.Vector3(0, 1.35, -0.2));

  useEffect(() => {
    if (target) {
      goal.current.set(target[0], target[1], target[2]);
      look.current.set(target[0] * 0.28, 1.1, target[2] * 0.2 + 0.2);
    } else {
      goal.current.set(6.1, 3.9, 7.5);
      look.current.set(0, 1.35, -0.2);
    }
  }, [target, reset]);

  useFrame((_, delta) => {
    const speed = 1 - Math.pow(0.001, delta);
    camera.position.lerp(goal.current, speed);
    const current = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position);
    current.lerp(look.current, speed);
    camera.lookAt(current);
  });
  return null;
}

function FrameMeter({ onFps }: { onFps: (fps: number) => void }) {
  const frames = useRef(0);
  const last = useRef(performance.now());
  useFrame(() => {
    frames.current += 1;
    const now = performance.now();
    if (now - last.current >= 1000) {
      onFps(Math.round((frames.current * 1000) / (now - last.current)));
      frames.current = 0;
      last.current = now;
    }
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Scene                                                              */
/* ------------------------------------------------------------------ */
function Scene({
  data,
  hovered,
  onHover,
  onSelect,
  focus,
  resetRef,
  onFps,
  shadows,
}: {
  data: StudioState | null;
  hovered: StationKind | null;
  onHover: (slug: StationKind | null) => void;
  onSelect: (slug: StationKind) => void;
  focus: [number, number, number] | null;
  resetRef: number;
  onFps: (fps: number) => void;
  shadows: boolean;
}) {
  const shared = { hovered, onHover, onSelect };
  return (
    <>
      <color attach="background" args={["#eef2ff"]} />
      <fog attach="fog" args={["#eef2ff", 16, 30]} />
      <hemisphereLight intensity={0.75} color="#ffffff" groundColor="#e8dfd1" />
      <directionalLight
        position={[4, 6.5, 4]}
        intensity={2.1}
        color="#fff3e0"
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      >
        <orthographicCamera attach="shadow-camera" args={[-8, 8, 8, -8, 0.1, 30]} />
      </directionalLight>
      <pointLight position={[-3, 2.4, 1]} intensity={12} color="#ffd9b0" distance={8} decay={2} />
      <pointLight position={[3.4, 2.2, 1.4]} intensity={9} color="#dbe4ff" distance={7} decay={2} />

      <Room />
      <Desk />
      <Monitor data={data} />

      <Interactive station={STATION_BY_SLUG.get("computer")!} {...shared}><Hitbox size={[1.3, 0.8, 0.8]} /></Interactive>
      <Interactive station={STATION_BY_SLUG.get("folder")!} {...shared}><FolderStation /></Interactive>

      <Interactive station={STATION_BY_SLUG.get("bookshelf")!} {...shared}><Bookshelf /></Interactive>

      <Interactive station={STATION_BY_SLUG.get("noticeboard")!} {...shared}><NoticeBoard /></Interactive>
      <Interactive station={STATION_BY_SLUG.get("calendar")!} {...shared}><CalendarStation /></Interactive>
      <Interactive station={STATION_BY_SLUG.get("frame")!} {...shared}><ProfileFrame /></Interactive>
      <Interactive station={STATION_BY_SLUG.get("showcase")!} {...shared}><ProjectShelf /></Interactive>
      <Interactive station={STATION_BY_SLUG.get("progress")!} {...shared}><ProgressDisplay achievements={data?.achievements ?? []} /></Interactive>

      <Interactive station={STATION_BY_SLUG.get("trophy")!} {...shared}>
        <TrophyCabinet achievements={data?.achievements ?? []} />
      </Interactive>

      <Interactive station={STATION_BY_SLUG.get("bench")!} {...shared}>
        <group position={[0, -0.86, 0]}><LabBench /></group>
      </Interactive>
      <Chair />

      <Interactive station={STATION_BY_SLUG.get("vision")!} {...shared}><VisionBoard /></Interactive>
      <Interactive station={STATION_BY_SLUG.get("phone")!} {...shared}><PhoneStation /></Interactive>

      <CameraRig target={focus} reset={resetRef} />
      <FrameMeter onFps={onFps} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */
export default function Studio() {
  const navigate = useNavigate();
  const { data, error, loading } = useAsyncStudio();
  const [hovered, setHovered] = useState<StationKind | null>(null);
  const [selected, setSelected] = useState<Station | null>(null);
  const [focus, setFocus] = useState<[number, number, number] | null>(null);
  const [reset, setReset] = useState(0);
  const [quality, setQuality] = useState<"high" | "balanced" | "low">("high");
  const [fps, setFps] = useState(0);
  const [webgl, setWebgl] = useState(true);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    const supported = Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
    setWebgl(supported);
  }, []);

  useEffect(() => {
    if (!data) return;
    setQuality(data.quality);
    if (data.last_object && STATION_BY_SLUG.has(data.last_object as StationKind)) {
      const station = STATION_BY_SLUG.get(data.last_object as StationKind)!;
      setSelected(station);
      setFocus(station.focus);
    }
  }, [data]);

  async function selectStation(slug: StationKind) {
    const station = STATION_BY_SLUG.get(slug);
    if (!station) return;
    setSelected(station);
    setFocus(station.focus);
    try {
      await api.patch("/students/me/studio", { last_object: slug, visited: true });
    } catch {
      /* the room still works when the save fails */
    }
  }

  function changeQuality(next: "high" | "balanced" | "low") {
    setQuality(next);
    void api.patch("/students/me/studio", { quality: next }).catch(() => undefined);
  }

  const shadows = quality === "high";
  const dpr: [number, number] = quality === "high" ? [1, 2] : quality === "balanced" ? [1, 1.5] : [0.75, 1];

  return (
    <div className="studio">
      <div className="studio-title">
        <Link to="/" className="btn btn-ghost btn-sm">Exit Studio</Link>
        <div style={{ color: "var(--navy)", fontWeight: 800, letterSpacing: "-0.02em" }}>COMPASS Studio</div>
        <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>Your journey. Your space.</span>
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
          shadows={shadows}
          dpr={dpr}
          camera={{ position: [6.1, 3.9, 7.5], fov: 46 }}
          gl={{ antialias: quality !== "low", powerPreference: "high-performance" }}
          onPointerMissed={() => {
            setSelected(null);
            setFocus(null);
            setReset((value) => value + 1);
          }}
        >
          <Suspense fallback={null}>
            <Scene
              data={data}
              hovered={hovered}
              onHover={setHovered}
              onSelect={(slug) => void selectStation(slug)}
              focus={focus}
              resetRef={reset}
              onFps={setFps}
              shadows={shadows}
            />
          </Suspense>
        </Canvas>
      )}

      <div className="studio-hud" aria-label="Room stations">
        <div className="row" style={{ background: "rgba(255,255,255,0.9)", padding: "8px 12px", borderRadius: 999, border: "1px solid var(--line)", maxWidth: "94vw", overflowX: "auto", flexWrap: "nowrap" }}>
          {STATIONS.map((station) => (
            <button
              key={station.slug}
              className={`btn btn-sm ${selected?.slug === station.slug ? "btn-primary" : "btn-ghost"}`}
              onClick={() => void selectStation(station.slug)}
              title={station.feature}
            >
              {station.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ position: "absolute", top: 18, right: selected ? 480 : 20, display: "flex", gap: 8, transition: "right var(--dur-med) var(--ease-out)" }}>
        <div className="row" style={{ background: "rgba(255,255,255,0.9)", padding: "6px 10px", borderRadius: 999, border: "1px solid var(--line)", fontSize: 11, color: "var(--muted)" }}>
          {fps} fps
          <span aria-live="polite" className="sr-only">{fps} frames per second</span>
        </div>
        <select className="select" style={{ width: 130 }} aria-label="Visual quality" value={quality} onChange={(event) => changeQuality(event.target.value as "high" | "balanced" | "low")}>
          <option value="high">High quality</option>
          <option value="balanced">Balanced</option>
          <option value="low">Low power</option>
        </select>
      </div>

      {selected && (
        <aside className="studio-panel" aria-label={`${selected.label} details`}>
          <div className="spread" style={{ marginBottom: 8 }}>
            <Badge tone="violet">{selected.feature}</Badge>
            <button
              className="btn btn-quiet btn-sm"
              onClick={() => {
                setSelected(null);
                setFocus(null);
                setReset((value) => value + 1);
              }}
            >
              Close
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

              {(selected.slug === "trophy" || selected.slug === "progress" || selected.slug === "showcase") && (
                <div>
                  <div className="stat-label">Verified skills</div>
                  {data.achievements.length === 0 ? (
                    <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>No verified skill yet. An assessment or a reviewed project adds the first one.</p>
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

              {selected.slug === "calendar" && (
                <div>
                  <div className="stat-label">Deadlines</div>
                  <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>
                    {data.evidence_count} evidence records. Open the opportunity hub for live deadlines.
                  </p>
                </div>
              )}

              {selected.slug === "showcase" && (
                <div>
                  <div className="stat-label">Projects</div>
                  {data.projects.length === 0 ? <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>No project submitted yet.</p> : (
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
            </div>
          )}

          <button className="btn btn-primary" style={{ width: "100%", marginTop: 16 }} onClick={() => navigate(selected.route)}>
            Open {selected.feature}
          </button>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)", marginTop: 12 }}>
            Studio objects read the same database as the standard interface. Changes made in a module are visible here
            when you return.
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
