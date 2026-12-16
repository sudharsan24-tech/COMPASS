# COMPASS Studio

An optional 3D workspace over the same application. V2 entry: **the interactive
globe**. Signed-in students drag the globe on `/` to rotate it, then click it (or
focus it and press Enter / Space) to open `/studio`. Visitors who are not signed
in are sent to the sign-in card on the landing page. The globe on `/login` is
decorative and says "Sign in to enter your workspace".

Leave: **Exit Studio** in the top-left of the room. The standard interface never
requires the 3D scene; the old sidebar, topbar and dashboard Studio buttons were
removed so there is one entry point.

## 1. Technology

| Concern | Choice |
| --- | --- |
| Renderer | Three.js via React Three Fiber |
| Helpers | Drei (`RoundedBox`, `Html`, pointer events) |
| Environment | Procedural PMREM probe built from emissive panels (no HDRI, no `RoomEnvironment` import) |
| Camera | Goal computed from real world-space bounds, tweened with GSAP (`power3.inOut`) |
| Motion | GSAP for the entry fade and camera moves; CSS for the HUD and panel |
| Loading | `React.lazy` + `Suspense`. Built chunk: `Studio-*.js` 125.3 kB (42.6 kB gzip); three.js 840.1 kB (227.6 kB gzip) |
| Assets | Original procedural geometry and canvas textures. No third-party models, textures or HDRIs. |

## 2. Room composition (V2, benchmark = bright home office)

- Back wall (z ≈ −3.435): floating bookshelf, project shelf, notice board,
  calendar, progress display.
- Left wall: profile frame, vision board; right wall: trophy cabinet.
- Desk (L-shaped oak, by a window with wooden blinds), monitor + chair, floor
  lamp, grey daybed, beige rug, dark floor, white floating shelves with plants
  and books, floor plant.
- Project workbench (front right) replaces the old assessment bench.
- PBR materials (roughness/metalness maps), normal/roughness canvas textures,
  soft shadows (quality dependent), PMREM environment, ACES Filmic tone mapping
  at exposure 1.02.

## 3. Stations (`studio/stations.ts`)

Each station defines `position`, `anchor`, `front`, `minDistance` and optional
`zoom`. Camera placement derives from the object's real bounds:

```
cameraGoal = worldCentre + front * distance(bounds, fov, aspect, zoom)
distance   = max(minDistance, max(radius/sin(vFov/2), radius/sin(hFov/2)) * 1.06 * zoom + 0.1)
```

The goal is clamped to `ROOM_BOUNDS`. `ROOM_VIEW` is the overview
(`position [1.15, 2.5, 6.35]`, look-at `[-0.2, 1.45, -1.35]`). A new selection
kills the running tween before starting the next.

| Object | Panel | Opens |
| --- | --- | --- |
| Study workstation | AI study companion (live tutor inside the monitor) | `/tutor` |
| Resume station | Living resume | `/resume` |
| Interview line | Interview practice | `/interview` |
| Floating bookshelf | Curriculum | `/curriculum` |
| Project shelf | Project showcase | `/skills` |
| Notice board | Opportunities | `/opportunities` |
| Calendar | Deadlines | `/opportunities` |
| Progress display | Readiness analytics | `/analytics` |
| Career vision board | Roadmap and gaps | `/roadmap` |
| Trophy cabinet | Achievements | `/skills` |
| Profile frame | Professional profile | `/profile` |
| Project workbench | Projects and practical evidence | `/skills` |

The dedicated assessment station and feature were removed in V2. Historical
assessment tables and rows are kept read-only; no active route creates, lists or
scores assessments.

## 4. Monitor desktop

The monitor screen holds a fixed 640 × 360 px HTML layout (`.desktop-screen`)
mapped with `distanceFactor={0.625}`: 640 px = 1.0 m, 360 px = 0.5625 m, which
matches the 1.0 m × 0.5625 m screen plane. The old `distanceFactor={2.4}` mapped
220 px content to 1.32 m on a 1.0 m screen without any bounded layout, so content
overflowed. The desktop now clips (`overflow: hidden`), scrolls internally and
shows the live tutor chat.

## 5. Interaction

- Hover: object lifts slightly, emissive tint, label appears.
- Click: camera eases to the station (1.15 s) or back to the overview (0.95 s);
  the panel slides in. Reduced motion: 0.01 s cuts.
- Keyboard: the HUD is a labelled group of buttons; Tab reaches every station;
  Enter opens; Escape closes the panel. The canvas is not focusable.
- Touch: pointer events unified; the HUD is the primary control on small screens.
- The last station is saved with `PATCH /students/me/studio`.

## 6. Quality modes and rendering

| Mode | Shadows | DPR bounds | Notes |
| --- | --- | --- | --- |
| Performance | off | 0.7 – 1.0 | no MSAA |
| High (default) | 2048 map | 1.0 – clamp(devicePixelRatio, 1.25, 2) | MSAA |
| Ultra (4K target) | 4096 map, PCFSoft | 1.25 – clamp(2160 / cssHeight, 2, 3.5) | targets a 2160-px-tall drawing buffer |

- Adaptive resolution: the scale drops by 0.85 when measured fps < 42 and recovers
  by 1.1 after 4 consecutive seconds at ≥ 57 fps, bounded by the mode's DPR range.
- `frameloop` is `"always"` only while a camera tween or hover is active, else
  `"demand"`, so the GPU is idle when the room is still and can serve Qwen3.
- The HUD reports the real drawing buffer size and DPR from `gl.domElement`.
- Legacy stored values `balanced` → `high`, `low` → `performance`.

Measured during the V2 session (Chromium preview, 1440 × 900 CSS, High mode):
drawing buffer **2880 × 1800 px**, DPR 2.0. In an earlier V1 run the scene ran at
144 fps on the RTX 5050 and a tutor call with Studio open took 28.4 s versus 9.1 s
closed. V2 fps and V2 concurrent-tutor latency were **not** re-measured after the
PBR/lighting upgrade; treat the V1 numbers as historical.

## 7. Fallback

- No WebGL: a card explains the requirement and links to the standard interface.
- Context loss: the canvas shows a retry button.
- Reduced motion: camera transitions become instant cuts.

## 8. What is not done

- No HDRI, no high-poly models: geometry and textures are procedural. It is a
  brighter, more furnished PBR room, not a photoreal scan.
- No character controller.
- No measured V2 GPU/AI contention benchmark (see section 6).
