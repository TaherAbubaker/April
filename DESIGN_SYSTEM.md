# April — Design System
Tokens live in `src/app/globals.css` (`@theme`). Keep this file in sync.

## Color
Surfaces: cream #fff7ea, paper #fcefdc, linen #f0dfc6 / #e2cba8. Text: ink #3b2c30, ink-soft #6e5a5e, ink-faint #9a878a. Brand: rose #b84568 (primary, white text 5.2:1), rose-deep #9a3454, blossom #f0a3b5, petal #fadadf. Accents: leaf, sun, sky, terracotta, dusk. Feedback: danger #b3362f.
## Typography
Display: Fraunces (headings). Body: Nunito. Pixel: Pixelify Sans (levels, codes, small badges only). All self-hosted via @fontsource.
## Shape & depth
Radii 8/14/22/30. Shadows `soft`, `lift`, `inset` — warm, low-contrast. Cards: paper/80, linen border.
## Components
Button (primary/soft/ghost), Card, Field/Input/FormMessage, Logo, PageHeader, ComingSoon (honest placeholder).
## Navigation
Desktop: fixed 15rem sidebar. Mobile: top bar + 6-item bottom nav with safe-area padding. Games get a distraction-free layout (later).
## Motion
Subtle; honours `prefers-reduced-motion` and `html[data-motion=reduced]`.
## Breakpoints
Tailwind defaults; shell switches at `md`, room sidebar at `lg`.
## Pixel art
Logical room 320x180, integer zoom, `image-rendering: pixelated`, no anti-aliasing. Warm low-contrast palette in `renderer/palette.ts`. One sprite per catalog key; anchor bottom-centre.
