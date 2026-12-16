# UI/UX Design System

## 1. Identity

COMPASS is a navigation product: the compass rose, the route line and the milestone marker
carry the brand. The interface is bright, high-contrast and calm. It is not a dark dashboard,
not a glassmorphism showcase and not a wall of identical cards.

Tagline: **From Education to Industry.** Studio tagline: **Your journey. Your space.**

## 2. Colour tokens (`frontend/src/styles/tokens.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--porcelain` | `#F8F9FF` | page background |
| `--violet` | `#635BFF` | primary action, active nav, focus ring |
| `--coral` | `#FF804A` | secondary action, urgency, "next move" |
| `--mint` | `#20CDB0` | verified, completed, positive |
| `--sun` | `#FFD54A` | attention, demo badge, highlights |
| `--navy` | `#172554` | primary text, hero surface |
| `--ink-2` | `#475069` | secondary text |
| `--line` | `#E3E6F2` | borders, dividers |
| `--surface` | `#FFFFFF` | cards |
| `--surface-2` | `#F1F3FC` | inset panels, table headers |

Contrast: navy on porcelain is 13.9:1, ink-2 on porcelain 7.4:1, white on violet 4.9:1.
Coral is used for large text and fills only, never for small body text on white.

## 3. Typography

- Display and headings: system UI stack with tight tracking (`-0.02em`), weights 600-800.
- Body: 15-16 px, line-height 1.6, max measure 72 characters.
- Numerals in stats: tabular, 32-56 px, weight 700.
- Labels: 11-12 px, uppercase, letter-spacing 0.08em, `--ink-2`.

## 4. Spacing, radius, elevation

- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64.
- Radius: 10 px (controls), 16 px (cards), 24 px (hero), 999 px (pills).
- Shadow: `0 1px 2px rgba(23,37,84,.06), 0 8px 24px rgba(23,37,84,.06)`; hover raises to
  `0 12px 32px rgba(23,37,84,.10)`.
- Motion: 160 ms (micro), 280 ms (panel), 520 ms (page), easing
  `cubic-bezier(.22,.61,.36,1)`.

## 5. Components (`components/ui.tsx`)

`Card`, `Stat`, `Badge`, `Button` (primary/secondary/ghost/danger), `Field`, `Select`,
`Progress`, `Ring`, `EmptyState`, `Skeleton`, `Tabs`, `Table`, `Callout`, `Sparkline`.

Rules:
- One primary action per view.
- Every number has a label and, where relevant, a method note.
- Every list has an empty state that says what to do next.
- Loading uses skeletons, never a spinner over the whole page.
- Errors are inline and specific ("Ollama is not running"), never a generic toast.

## 6. Layout

- Desktop: 248 px sidebar, 12-column content grid, max width 1280 px.
- Tablet: sidebar collapses to icons at 1024 px.
- Mobile: bottom-safe single column, cards stack, tables become definition lists.
- The hero on the dashboard is the only full-bleed surface; everything else is on porcelain.

## 7. Motion

- GSAP: hero entrance, readiness ring sweep, roadmap node reveal, Studio camera moves.
- Motion (Framer): panel open/close, list stagger, hover lift.
- Lenis: only on the marketing-style login page.
- `prefers-reduced-motion: reduce` disables transforms and reduces durations to 1 ms.
- No animation blocks an action: the roadmap is interactive during its reveal.

## 8. Data visualisation

Recharts, with a consistent palette: violet = student, mint = verified, coral = gap,
sun = opportunity, navy = reference line.

- Every chart has a title, a unit and an accessible summary line (`aria-label` plus a
  visually hidden table for screen readers).
- No chart shows a percentage that is not computed from stored data.
- Readiness is shown as a ring with the exact number and the word "coverage", never as a
  probability.

## 9. Accessibility

- Target WCAG 2.2 AA: contrast, focus visible (2 px violet ring, 2 px offset), 44 px touch
  targets, logical heading order, labelled form controls, `aria-live` for async results.
- Keyboard: all Studio stations are buttons in a labelled group; Escape closes the panel;
  the 3D canvas is not a keyboard trap.
- Charts have text alternatives; colour is never the only signal (icons and labels too).
- The whole product works without WebGL.

## 10. Studio visual language

Warm porcelain walls, oak desk, mint rug, violet chair, navy display. Objects use the same
accent colours as the interface so the mapping is learnable: violet = study, coral = career,
mint = achievement, sun = opportunities.

## 11. What was deliberately avoided

Dark-first themes, neon gradients, glass panels over photos, particle fields, stock
illustrations of people, fake dashboards with random percentages, and animation that delays
a task.
