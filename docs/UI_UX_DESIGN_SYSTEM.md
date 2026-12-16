# UI/UX Design System (V2)

## 1. Identity

COMPASS is a navigation product: the compass rose, the route line and the milestone
marker carry the brand. V2 adopts the visual language of the MIT-licensed **Lumen**
SaaS landing template (see `docs/REFERENCE_AUDIT.md` → Lumen and
`THIRD_PARTY_NOTICES.md`) and adapts it to COMPASS's light, calm, evidence-first
identity. No Lumen branding, copy, imagery or font files are used.

Tagline: **From Education to Industry.** Studio tagline: **Your journey. Your space.**

## 2. Colour tokens (`frontend/src/styles/tokens.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#F7F9FC` | page background |
| `--bg-2` | `#EDF2F8` | inset panels, table headers, alternating bands |
| `--text` | `#14213D` | primary text |
| `--text-2` | `#526078` | secondary text |
| `--accent` | `#635BFF` | primary action, active nav, focus ring |
| `--teal` | `#14B8A6` | verified, completed, positive |
| `--warm` | `#FF805D` | secondary accent, urgency |
| `--surface` | `#FFFFFF` | cards |
| `--line` | hairline border colour derived from the text colour at low alpha |

Contrast: text `#14213D` on `#F7F9FC` ≈ 15.8:1, text-2 `#526078` on `#F7F9FC`
≈ 6.1:1, white on accent `#635BFF` ≈ 5.1:1. Warm is used for large text and
fills only, never for small body text on white. Light theme only; there is no
dark-first mode.

## 3. Typography

- Display and headings: **Geist** (loaded from Google Fonts with system
  fallbacks), tight tracking, weights 500–700.
- Accent phrase: **Instrument Serif** italic (`<em>`) inside headings, e.g.
  "Your education has a *destination.*"
- Numbers / labels / telemetry: **Geist Mono**, 11–12 px uppercase, letter
  spacing 0.08em.
- Body: Geist 15–16 px, line height 1.6, max measure 72 characters.
- Font files are not bundled or redistributed; attribution and licence note are
  in `THIRD_PARTY_NOTICES.md`.

## 4. Lumen-derived components

| Pattern | Class / location | Notes |
| --- | --- | --- |
| Floating pill nav | `.lumen-nav` (Landing, Shell) | rounded capsule, hairline border, blur |
| Launch badge | `.launch` | small pill with dot, uppercase mono |
| Serif-italic hero | `.landing-hero`, `.hero-title em` | display type with one italic word |
| Telemetry strip | `.telemetry` | bordered 4-cell fact strip, mono labels |
| Specular pill button | `.btn-primary`, `.btn-secondary` | gradient highlight + inner sheen, 999 px radius |
| Hairline cards | `.card`, `.principle-grid` | 1 px border, 18–24 px radius, soft shadow |
| Grain overlay | `.grain` | tiny SVG noise layer, pointer-events none |
| Giant footer wordmark | `.wordmark` | oversized COMPASS wordmark clipped at the footer |
| Particle globe | `components/Globe.tsx` | adapted from Lumen `js/scene.js` (MIT): landmask points, fresnel glass ring, PMREM environment, light palette, drag/click interaction added |
| Route hero | `.route-hero` | light hero band on standard pages |

## 5. Spacing, radius, elevation

- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64.
- Radius: 10 px (controls), 16 px (cards), 24 px (hero), 999 px (pills).
- Shadow: soft, low-alpha navy; hover raises by one step.
- Motion: 160 ms (micro), 280 ms (panel), 520 ms (page), easing
  `cubic-bezier(.22,.61,.36,1)`; GSAP for Studio camera and hero entrance.

## 6. Components (`components/ui.tsx`)

`Card`, `Stat`, `Badge`, `Button` (primary/secondary/ghost/danger), `Field`, `Select`,
`Progress`, `Ring`, `EmptyState`, `Skeleton`, `Tabs`, `Table`, `Callout`, `Sparkline`.

Rules:
- One primary action per view.
- Every number has a label and, where relevant, a method note.
- Every list has an empty state that says what to do next.
- Loading uses skeletons, never a spinner over the whole page.
- Errors are inline and specific ("Ollama is not running"), never a generic toast.

## 7. Layout

- Landing (`/login`): pill nav, hero with globe, telemetry strip, sign-in card,
  three principle cards, wordmark footer.
- App shell: top bar with brand, role, notifications and sign out; content max
  width 1280 px. Studio is entered only from the globe on `/`.
- Dashboard: light `.route-hero` with the interactive globe as the Studio entry.
- Mobile: single column, cards stack, tables become definition lists, HUD scrolls.

## 8. Data visualisation

Recharts with the same accent palette: accent = student, teal = verified,
warm = gap/attention, navy = reference line.

- Every chart has a title, a unit and an accessible summary line.
- No chart shows a percentage that is not computed from stored data.
- Readiness is shown as a ring with the exact number and the word "coverage",
  never as a probability.

## 9. Accessibility

- Target WCAG 2.2 AA: contrast, focus visible (2 px accent ring, 2 px offset), 44 px
  touch targets, logical heading order, labelled form controls, `aria-live` for
  async results.
- Globe: `role="button"`, Enter/Space opens it, drag rotates with a pointer
  threshold so clicks are not swallowed, `aria-label` explains the action.
- Studio: stations are buttons in a labelled group; Escape closes the panel; the
  canvas is not a keyboard trap.
- `prefers-reduced-motion: reduce` disables transforms and shortens Studio
  camera moves to instant cuts.
- The whole product works without WebGL.

## 10. Studio visual language

Bright home-office benchmark: oak L-desk by a window with wooden blinds, monitor
with a bounded 640 × 360 desktop, white/grey chair, white floating shelves with
plants and books, floor lamp, grey daybed, beige rug, dark floor, PBR materials
and a procedural PMREM environment. Accent mapping stays learnable: accent =
study, warm = career, teal = achievement/evidence, sun = opportunities.

## 11. What was deliberately avoided

Dark-first themes, neon gradients, glass panels over photos, stock illustrations
of people, fake dashboards with random percentages, Lumen brand assets/copy, and
animation that delays a task.
