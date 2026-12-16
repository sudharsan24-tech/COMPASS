# COMPASS Studio

An optional 3D workspace over the same application. Entry: **Enter COMPASS Studio** on the
dashboard. Exit: **Exit Studio** in the top-left of the room. The standard interface never
requires the 3D scene.

## 1. Technology

| Concern | Choice |
| --- | --- |
| Renderer | Three.js via React Three Fiber |
| Helpers | Drei (`RoundedBox`, `Html`, `Environment`-free lighting, `AdaptiveDpr`) |
| Camera | Custom spring interpolation in `Studio.tsx` (`goal`/`look` refs, damped each frame) |
| Motion | GSAP for the entry fade, CSS transitions for the HUD |
| Loading | `React.lazy` + `Suspense`; the Studio is a separate 25.5 kB chunk, three.js is its own 832 kB chunk |
| Assets | Original procedural geometry only. No third-party models, textures or HDRIs. |

## 2. Room composition

```
                 back wall (z = -3.45)
  progress display  profile frame  calendar  notice board  project shelf
        (dark)          (violet)     (grid)     (cork)        (shelf)

  left wall (x = -5.1)                          right wall (x = 5.1)
   vision board  bookshelf                       trophy cabinet
   plant

                    desk + monitor + chair
                    phone, resume folder
                    rug (mint)
                    lab bench (front right)
```

Lighting: hemisphere (sky porcelain, ground warm) + directional key light with soft shadows
+ two low-intensity point fills. No post-processing chain, so the scene stays cheap.

## 3. Object → feature map (`studio/stations.ts`)

| Object | Panel | Opens |
| --- | --- | --- |
| Study workstation | AI study companion | `/tutor` |
| Bookshelf | Curriculum | `/curriculum` |
| Notice board | Opportunities | `/opportunities` |
| Trophy cabinet | Achievements | `/dashboard#achievements` |
| Resume station | Resume | `/resume` |
| Innovation bench | Assessments and projects | `/assess` |
| Career vision board | Roadmap and gaps | `/roadmap` |
| Interview line | Interview practice | `/interview` |
| Calendar | Deadlines and drives | `/placement` |
| Profile frame | Profile and links | `/profile` |
| Project shelf | Projects | `/skills#projects` |
| Progress display | Analytics | `/analytics` |

Each station has a hover label ("Bookshelf · Open"), a pointer cursor, a focus ring on the
HUD button, and a panel with a one-line description, the student's live data and an **Open**
button that routes to the full module.

## 4. Interaction

- Hover: object lifts 2 cm, emissive tint, label appears.
- Click: camera eases to the station's `focus` point over ~0.9 s, then the panel slides in.
- Close: camera returns to the room view; the panel closes; the last station is saved with
  `PATCH /students/me/studio`.
- Keyboard: the HUD is a labelled group of buttons; Tab reaches every station; Enter opens;
  Escape closes the panel. The canvas itself is not focusable, so it cannot trap focus.
- Touch: pointer events are unified; the HUD is the primary control on small screens.

## 5. Personalisation (data-driven)

The monitor renders the student's name, semester, target role, evidence count and verified
skill count from `GET /students/me/studio`. The trophy cabinet shows one trophy per verified
achievement (up to six) and an empty shelf when there are none. The notice board shows the
count of recommended opportunities. No achievement is displayed without a stored record.

## 6. Performance

| Setting | Shadows | DPR | Geometry |
| --- | --- | --- | --- |
| High quality | 2048 map, soft | up to 2 | full |
| Balanced | 1024 map | up to 1.5 | full |
| Low power | off | 1 | reduced |

Measured on the development machine (RTX 5050, 1440×900, Chromium): **144 fps** in High
quality, reported by the in-scene FPS meter. The value is capped by the display refresh rate,
so it shows "the frame budget is not the limit", not a benchmark ceiling.

Concurrent AI: with the Studio open, a tutor call took 28.4 s versus 9.1 s with the scene
closed. Both models share the GPU; this is the measured cost of running them together.

## 7. Fallback

- No WebGL: a card explains that the 3D room needs WebGL and links to the standard
  interface. Every feature remains reachable.
- Context loss: the canvas shows a retry button.
- Reduced motion: camera transitions become instant cuts.

## 8. What is not done

- No textures, no PBR material library, no HDRI: the room is procedural, so it does not meet
  the "8K-grade cinematic" bar in the directive. It is an honest, clean, original room, not a
  photoreal one.
- No character controller: navigation is by object selection, as the directive requires.
- No LOD or instancing: the scene has ~40 meshes, so neither is needed yet.
