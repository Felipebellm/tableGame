---
version: alpha
name: TableGame — Forge & Grit
description: |
  A virtual tabletop dressed as a desert workshop. Steampunk leads: brass plates with rivets, meshing gears, engraved type and keys that press down onto a darker plate. Punk Grunge is the single accent style: film grain behind the page, a hazard-tape strip and one rotated rubber stamp per screen. Desert orange runs through the palettes rather than as a third style. Structure borrows the discipline of a quiet console UI: one main action colour per screen, three surface tiers, calm forms. Five colour themes share every token name; the default is Desert Forge. Colours below are Desert Forge; the other four themes are listed under Colors.

colors:
  primary: "#e8772e"
  base: "#1c130c"
  raised: "#2a1d13"
  sunken: "#140d08"
  line: "#8c6b4a"
  line-soft: "#4a3624"
  fg: "#f4e7d4"
  fg-muted: "#c7b299"
  fg-strong: "#fff7eb"
  contrast: "#b08d57"
  contrast-light: "#d4c0a3"
  contrast-dark: "#7b633d"
  on-contrast: "#1c130c"
  accent: "#e8772e"
  accent-hover: "#f08a45"
  on-accent: "#1c130c"
  danger: "#ff7a66"
  success: "#8fcb8f"
  focus: "#f2b66d"

typography:
  display:
    fontFamily: Rye
    fontSize: 3.5rem
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: -0.01em
  h1:
    fontFamily: Archivo Variable
    fontSize: 1.875rem
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: -0.02em
  h2:
    fontFamily: Archivo Variable
    fontSize: 1.375rem
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: 0em
  h3:
    fontFamily: Archivo Variable
    fontSize: 1.125rem
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: 0em
  body:
    fontFamily: Archivo Variable
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: 0em
  body-sm:
    fontFamily: Archivo Variable
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0em
  label:
    fontFamily: Courier Prime
    fontSize: 0.8125rem
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: 0.05em
  caption:
    fontFamily: Archivo Variable
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: 0em

rounded:
  sm: 3px
  md: 6px
  lg: 10px
  full: 9999px

spacing:
  half: 4px
  "1": 8px
  "1.5": 12px
  "2": 16px
  "3": 24px
  "4": 32px
  "5": 40px

components:
  page:
    backgroundColor: "{colors.base}"
    textColor: "{colors.fg}"
    typography: "{typography.body}"
  page-title:
    textColor: "{colors.fg-strong}"
    typography: "{typography.h1}"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 8px 16px
    height: 44px
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.on-accent}"
  button-secondary:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.fg}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 8px 16px
    height: 44px
  input:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.fg}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 8px 12px
  input-border:
    backgroundColor: "{colors.line}"
    height: 1px
  focus-ring:
    backgroundColor: "{colors.focus}"
    width: 2px
  field-error:
    textColor: "{colors.danger}"
    typography: "{typography.body-sm}"
  field-success:
    textColor: "{colors.success}"
    typography: "{typography.body-sm}"
  divider:
    backgroundColor: "{colors.line-soft}"
    height: 2px
  rivet:
    backgroundColor: "{colors.contrast-light}"
    rounded: "{rounded.full}"
    size: 7px
  gear:
    backgroundColor: "{colors.contrast-dark}"
  plate:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.fg}"
    rounded: "{rounded.lg}"
    padding: 24px
  poster:
    backgroundColor: "{colors.contrast}"
    textColor: "{colors.on-contrast}"
    rounded: "{rounded.lg}"
    padding: 40px
  field-label:
    textColor: "{colors.fg-muted}"
    typography: "{typography.label}"
  stamp:
    textColor: "{colors.accent}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: 4px 10px
---

## Overview

TableGame is where a game master and players meet to run campaigns. The interface should feel like a well-used workshop in the desert: warm metal, worn paper, a little dust. It must never get in the way of play, so the style lives in the **display layer** (brand, poster band, headings, stamps, empty and loading states) while forms, tables and navigation stay plain and consistent.

- **Lead style: Steampunk.** Brass plates, rivets in the corners, two meshing gears as the brand mark, typewriter labels, buttons that sit on a darker plate and press down.
- **Accent style: Punk Grunge.** Film grain behind the page, one hazard-tape strip on the poster, one rotated rubber stamp per screen. Never more.
- **Desert orange** is the default action colour and appears in the palettes (burnt orange, terracotta, sand), not as a third style.
- **Structure** follows a quiet console UI: one main action colour per screen, three surface tiers, 8px grid, calm forms.

### Style layers

TableGame will have many kinds of pages, so each part of the app (a layer) can have its own look. The two-style limit applies inside each layer, not to the app as a whole. All layers share the five colour themes, the tokens and the body fonts (Archivo, Courier Prime), so the app still reads as one product. A layer may bring its own display face for headings.

| Layer | Screens | Styles |
| --- | --- | --- |
| App | Sign-in, invitations, lobby, settings, table tools | Steampunk leading, Punk Grunge as the accent (everything in this file) |
| Story and lore | Campaign lore, world and character pages | Romantasy, or Gothic for darker campaigns |

The story and lore layer has no tokens or components yet. Before a new layer gets its first screen, add it to this table with its style pair.

Tokens live in [`frontend/src/index.css`](frontend/src/index.css). Theme names live in [`frontend/src/theme/themes.js`](frontend/src/theme/themes.js), and the boot script in [`frontend/index.html`](frontend/index.html) repeats the ids so the saved theme applies before first paint.

## Colors

`primary` in the front matter is an alias of `accent` for tools that expect it; the code uses `accent`.

Every theme defines the same roles as `--tg-*` CSS variables under `[data-theme='<id>']`. Tailwind reads them through `@theme inline`, so `bg-raised` or `text-accent` follows the active theme. Components never contain a hex value.

| Role (Design Reference) | Tokens | Tailwind | Use |
| --- | --- | --- | --- |
| Color 1, Base | `base`, `raised`, `sunken` | `bg-base`, `bg-raised`, `bg-sunken` | Page, plates (cards), inputs and wells |
| Color 2, Structure | `fg`, `fg-muted`, `fg-strong`, `line`, `line-soft` | `text-fg`, `text-fg-muted`, `text-fg-strong`, `border-line` | Text, headings, borders, dividers |
| Color 3, Contrast | `contrast`, `contrast-light`, `contrast-dark`, `on-contrast` | `bg-contrast`, `text-on-contrast` | The brass poster band, gears, rivets, avatar |
| Accent | `accent`, `accent-hover`, `on-accent` | `bg-accent`, `text-on-accent` | The one main action per screen, links, the stamp |
| States | `danger`, `success`, `focus` | `text-danger`, `outline-focus` | Errors, confirmations, focus rings |

Balance: about 60% Base, 30% Structure, 10% Contrast, Accent under 5%.

### The five themes

| Theme | Scheme | base | raised | fg | contrast | accent | Mood |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `desert-forge` (default) | dark | `#1c130c` | `#2a1d13` | `#f4e7d4` | `#b08d57` | `#e8772e` | Burnt orange on scorched leather and brass |
| `brass-clockwork` | light | `#eadfc8` | `#f5efe2` | `#2e2017` | `#b08d57` | `#276e62` | Verdigris on polished brass and workshop paper |
| `rust-riot` | dark | `#121110` | `#1d1b19` | `#edeae4` | `#9c4426` | `#c6ff00` | Acid lime on soot and oxidised rust (the grunge theme) |
| `parchment-map` | light | `#f1e4cf` | `#f8f1e5` | `#26213f` | `#65724a` | `#a8461c` | Terracotta ink on an old campaign map |
| `desert-night` | dark | `#15122a` | `#211c3d` | `#f1e4cf` | `#c8693c` | `#3cc6b8` | Teal lantern light over indigo dunes |

The full set per theme (sunken, line, muted, strong, contrast light/dark, on-colours, danger, success, focus) is in `index.css`.

### Contrast

Measured for all five themes with the WCAG 2 formula; every pair passes:

- Text 4.5:1 or more: `fg`, `fg-muted` on base, raised and sunken; `on-accent` on `accent` and `accent-hover`; `on-contrast` on `contrast`; `accent` and `accent-hover` as text on raised (links, stamp); `danger` on raised, base and sunken; `success` on raised.
- Graphics 3:1 or more: `line` on raised and sunken (input borders); `focus` on base, raised and sunken.

On the dark themes the primary button label uses the base colour (`on-accent` equals `base` or near it).

## Typography

Three families, self-hosted with Fontsource (`font-display: swap`):

- **Rye** (display, 400 only): the brand name and nothing else. Never bold it; the family has no bold.
- **Archivo Variable** (UI, body, headings): weights 100–900, width 62–125%. Page titles use `font-stretch-semi-expanded` (112.5%) for an engraved-plate feel.
- **Courier Prime** (400, 700): field labels, stamps, loading lines. Set in caps with `uppercase`; the copy itself stays in natural case.

| Role | Tailwind | Size | Line-height | Weight | Tracking |
| --- | --- | --- | --- | --- | --- |
| Display | `font-display text-display` | clamp(2.5rem, 1.75rem + 3vw, 3.5rem) | 1.1 | 400 | -0.01em |
| H1 | `text-h1` | 1.875rem | 1.2 | 800 | -0.02em |
| H2 | `text-h2` | 1.375rem | 1.25 | 700 | 0 |
| H3 | `text-h3` | 1.125rem | 1.3 | 650 | 0 |
| Body | `text-body` | 1rem | 1.55 | 400 | 0 |
| Body small | `text-body-sm` | 0.875rem | 1.5 | 400 | 0 |
| Label | `font-mono text-label uppercase` | 0.8125rem | 1.3 | 700 | 0.05em |
| Caption | `text-caption` | 0.8125rem | 1.45 | 400 | 0 |

Tailwind's default size scale is removed (`--text-*: initial`), so only these roles exist. Inputs are always 16px so iOS does not zoom. Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`, long copy is capped with `max-w-prose`. Changing numbers and dates use `tabular-nums`; dates go through `Intl.DateTimeFormat`.

## Layout

- **8px grid.** `--spacing` is 0.5rem, so `p-1` is 8px, `p-2` is 16px, `p-0.5` is 4px. Controls are at least 44px tall (`min-h-5.5`).
- **Signed-out screens** (`AuthLayout`): a brass poster band beside the form plate on wide screens; on phones the poster shrinks to the brand and stamp above the form.
- **Signed-in screens**: a header with the brand, theme picker, avatar and Log Out; content in a single column up to 48rem (`max-w-3xl`).
- Safe-area insets are applied to `body`.

## Elevation & Depth

Depth comes from metal, not from floating cards:

- **Plate** (`plate` utility): raised surface, 1px `line` border, an inner top highlight, a 1px lower lip and a soft long shadow. `emboss` gives the same lift to surfaces that set their own colours (the poster).
- **Key press**: a button's face sits 3px above a darker plate (`bg-accent-plate`, `bg-raised-plate`) and moves down onto it when pressed. Only `transform` animates.
- **Wells**: inputs and result boxes use `sunken` with an inset shadow.
- **Grain**: an SVG noise layer fixed behind the content (`body::before`, z-index -1). It never sits on top of text, so it cannot lower contrast.
- **Glow**: a faint radial of the Contrast colour at the top of the page, like a low desert sun.

## Shapes

- Radii: 3px (`rounded-sm`, swatches and stamps), 6px (`rounded-md`, inputs and buttons), 10px (`rounded-lg`, plates), full (avatar).
- **Rivets** (`rivets` utility): four brass rivets drawn with radial gradients, 8px in from each corner. The element needs `relative`.
- **Gears**: one generated SVG path per gear type (trapezoid teeth, axle hole, round windows). Two meshing gears form the brand mark; a large one sits half outside the poster.
- **Hazard tape** (`hazard`): diagonal stripes of accent and base, 8px tall, top of the poster only.
- **Engraved rule** (`rule-engraved`): a 2px divider, dark line over a highlight.

## Components

All shared pieces are in [`frontend/src/components/ui.jsx`](frontend/src/components/ui.jsx).

### Buttons

`<Button variant="primary|secondary" size="md|sm" busy>`. Primary is the one main action on a screen. Labels are in Title Case and name the action (“Create Link”, not “Submit”). While `busy`, the button shows a turning gear, sets `aria-busy` and refuses a second submit; its label ends with an ellipsis (“Signing In…”).

### Inputs and fields

`<Field id label hint error>` wraps a control with the class `field`. The label is a typewriter-caps `<label htmlFor>`. Hints and errors sit under the control and are linked with `aria-describedby` (`describedBy()` in `lib/forms.js`). Errors appear in `danger`, say how to fix the problem, and on submit the first invalid field gets focus. Read-only fields drop the well and use `fg-muted`. Email inputs set `spellCheck={false}`, `autoCapitalize="none"` and `inputMode="email"`; placeholders show an example and end with “…”.

### Plates and alerts

`<Plate>` is a riveted `section`; label it with `aria-labelledby`. `<Alert>` is the form-level error (`role="alert"`), mounted inside `AnimatePresence`.

### Stamp

One per screen, `aria-hidden`, rotated a few degrees, double-ruled and worn by a noise mask. It repeats something the page already says (“Invite only”, “Session zero”), so hiding it from assistive tech loses nothing.

### Theme picker

`ThemeSwitcher`: a disclosure button (`aria-expanded`) opening a plate of native radios. Arrow keys preview themes live; Escape returns focus to the button; Tab-out or a click outside closes it. Swatches read each theme's real variables by setting `data-theme` on the swatch itself. The choice is saved in `localStorage` under `tablegame.theme`, applied before first paint, synced across tabs, and copied into `<meta name="theme-color">`.

### Motion (motion.dev)

The app is wrapped in `<MotionConfig reducedMotion="user">`: with the OS setting “reduce motion”, movement snaps into place.

- Route change: the page fades and lifts 8px in, fades out in 150ms (`AnimatePresence mode="wait"` keyed by path).
- Plates on a page arrive one after another (`Stagger`, 80ms apart).
- Buttons: hover lifts 1px, press sinks 2px, spring.
- Errors, the invite result and the “Copied” label fade and slide 4–8px.
- Theme picker: the selected highlight slides between options (`layoutId`).
- Gears wind into place once on mount and turn only while something is loading. Nothing loops on its own.

Only `transform` and `opacity` animate. SVG rotation is on a `<g>` with `transform-box: fill-box` and a centred origin.

## Do's and Don'ts

- Do use the role tokens (`bg-raised`, `text-fg-muted`). Don't write hex values or Tailwind default colours in components; the defaults are removed.
- Do keep one primary button per screen. Don't use the accent for decoration beyond the stamp and hazard strip.
- Do keep Steampunk and Grunge in the display layer. Don't add grain, stamps or rotation to forms, tables or navigation.
- Don't add a third style within a layer, and don't start a new layer until it has a row in **Style layers**. Don't use Rye for anything except the brand.
- Do test a new screen in all five themes, two light and three dark.
- Do give every interactive element a visible `:focus-visible` outline in `focus`. Don't remove outlines.
- Don't animate layout properties or `box-shadow`; animate `transform` and `opacity`.
- Don't add autoplaying loops. A gear turns only while work is in progress.
- Do keep text selectable, and keep the brand name in `translate="no"`.
- All art (gears, stamps, textures) is original. Don't use any real brand's logo, characters or artwork, and don't use D&D branding.
