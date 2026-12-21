---
version: alpha
name: TableGame — Quiet Serif
description: |
  A virtual tabletop whose everyday screens stay out of the way. Statement Serif, kept quiet: page and section titles in a warm serif, everything else in a plain sans, flat cards with thin borders, generous space and one main action colour per screen. No texture, ornament or rotation on app screens. Five colour themes share every token name; the default is Midnight. Colours below are Midnight; the other four themes are listed under Colors.

colors:
  primary: "#45f0a9"
  base: "#0a0e22"
  raised: "#181c2f"
  sunken: "#070916"
  line: "#787a85"
  line-soft: "#2e3245"
  fg: "#eef1ff"
  fg-muted: "#858999"
  fg-strong: "#f6f7ff"
  contrast: "#4c3bb8"
  on-contrast: "#ffffff"
  accent: "#45f0a9"
  accent-hover: "#66f3b8"
  on-accent: "#0a0e22"
  danger: "#ff8a80"
  success: "#7ddc8a"
  focus: "#45f0a9"

typography:
  h1:
    fontFamily: Fraunces Variable
    fontSize: 1.875rem
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.02em
  h2:
    fontFamily: Fraunces Variable
    fontSize: 1.375rem
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.01em
  brand:
    fontFamily: Fraunces Variable
    fontSize: 1.125rem
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: 0em
  h3:
    fontFamily: Archivo Variable
    fontSize: 1.125rem
    fontWeight: 600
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
    fontFamily: Archivo Variable
    fontSize: 0.875rem
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0em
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
  "6": 48px

components:
  page:
    backgroundColor: "{colors.base}"
    textColor: "{colors.fg}"
    typography: "{typography.body}"
  page-title:
    textColor: "{colors.fg-strong}"
    typography: "{typography.h1}"
  section-title:
    textColor: "{colors.fg-strong}"
    typography: "{typography.h2}"
  brand:
    textColor: "{colors.fg-strong}"
    typography: "{typography.brand}"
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
    textColor: "{colors.fg}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 8px 16px
    height: 44px
  button-secondary-hover:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.fg-strong}"
  card:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.fg}"
    rounded: "{rounded.lg}"
    padding: 24px
  card-border:
    backgroundColor: "{colors.line-soft}"
    height: 1px
  divider:
    backgroundColor: "{colors.line-soft}"
    height: 1px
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
  field-label:
    textColor: "{colors.fg}"
    typography: "{typography.label}"
  field-hint:
    textColor: "{colors.fg-muted}"
    typography: "{typography.caption}"
  field-error:
    textColor: "{colors.danger}"
    typography: "{typography.body-sm}"
  field-success:
    textColor: "{colors.success}"
    typography: "{typography.body-sm}"
  link:
    textColor: "{colors.accent}"
    typography: "{typography.body-sm}"
  avatar:
    backgroundColor: "{colors.contrast}"
    textColor: "{colors.on-contrast}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
    size: 32px
---

## Overview

TableGame is where a game master and players meet to run campaigns. The everyday screens (signing in, accepting an invitation, the lobby, settings) are tools, so they stay quiet and get out of the way. The look is **Statement Serif, kept quiet** (style 2 in the Design Reference):

- **Serif titles.** Page and section titles (`h1`, `h2`) and the brand name are set in Fraunces. They carry all of the character.
- **Plain everything else.** Labels, body text, buttons and inputs use Archivo, in natural case.
- **Flat and spacious.** Cards are flat with one thin border. Dividers are 1px lines. No texture, ornament, rotation or gradients.
- **One main action colour per screen**, three surface tiers, an 8px grid.

On 2026-12-21 this replaced the earlier Steampunk look with a Punk Grunge accent and desert orange palettes, which was too heavy for everyday screens.

Tokens live in [`frontend/src/index.css`](frontend/src/index.css). Theme names live in [`frontend/src/theme/themes.js`](frontend/src/theme/themes.js), and the boot script in [`frontend/index.html`](frontend/index.html) repeats the ids so the saved theme applies before first paint.

### Style layers

TableGame will have many kinds of pages, so each part of the app (a layer) can have its own look. The two-style limit applies inside each layer, not to the app as a whole. All layers share the five colour themes, the tokens and the body font (Archivo), so the app still reads as one product. A layer may bring its own display face for headings.

| Layer | Screens | Styles |
| --- | --- | --- |
| App | Sign-in, invitations, lobby, settings, table tools | Statement Serif, kept quiet (everything in this file) |
| Story and lore | Campaign lore, world and character pages | Romantasy, or Gothic for darker campaigns |

The story and lore layer has no tokens or components yet. Before a new layer gets its first screen, add it to this table with its style pair.

## Colors

`primary` in the front matter is an alias of `accent` for tools that expect it; the code uses `accent`.

Every theme defines the same roles as `--tg-*` CSS variables under `[data-theme='<id>']`. Tailwind reads them through `@theme inline`, so `bg-raised` or `text-accent` follows the active theme. Components never contain a hex value.

| Role (Design Reference) | Tokens | Tailwind | Use |
| --- | --- | --- | --- |
| Color 1, Base | `base`, `raised`, `sunken` | `bg-base`, `bg-raised`, `bg-sunken` | Page, cards, inputs and wells |
| Color 2, Structure | `fg`, `fg-muted`, `fg-strong`, `line`, `line-soft` | `text-fg`, `text-fg-muted`, `text-fg-strong`, `border-line` | Text, headings, borders, dividers |
| Color 3, Contrast | `contrast`, `contrast-light`, `contrast-dark`, `on-contrast` | `bg-contrast`, `text-on-contrast` | The avatar and theme swatches today; section bands later |
| Accent | `accent`, `accent-hover`, `on-accent` | `bg-accent`, `text-on-accent` | The one main action per screen, links, text selection |
| States | `danger`, `success`, `focus` | `text-danger`, `outline-focus` | Errors, confirmations, focus rings |

Balance: about 60% Base, 30% Structure, 10% Contrast, Accent under 5%.

### The five themes

Base, Structure, Contrast and Accent come straight from a Design Reference palette. Raised, sunken, line, muted and the state colours are mixes of those, measured for contrast.

| Theme | Palette | Scheme | base | raised | fg | contrast | accent | Mood |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `midnight` (default) | 34 Polar Night | dark | `#0a0e22` | `#181c2f` | `#eef1ff` | `#4c3bb8` | `#45f0a9` | Mint on deep navy |
| `stained-glass` | 17 Stained Glass | dark | `#1b1630` | `#28233a` | `#f2e8cf` | `#5b2a86` | `#d4af37` | Gold on violet |
| `charcoal` | 16 Acid Flyer | dark | `#111111` | `#1f1f1f` | `#f2f2f2` | `#4a4a4a` | `#c6ff00` | Acid lime on black, highest contrast |
| `vellum` | 18 Illuminated Vellum | light | `#f1e6c8` | `#f7f1e1` | `#2a1a0e` | `#7a1e1e` | `#1f4e79` | Blue ink on cream |
| `ivory` | 46 Maison | light | `#f7f4ee` | `#fbf9f6` | `#141414` | `#cbbfae` | `#18392b` | Forest green on ivory paper |

The full set per theme (sunken, line, muted, strong, contrast light/dark, on-colours, danger, success, focus) is in `index.css`.

### Contrast

Measured for all five themes with the WCAG 2 formula; every pair passes:

- Text 4.5:1 or more: `fg` and `fg-muted` on base, raised and sunken; `fg-strong` on raised; `on-accent` on `accent` and `accent-hover`; `accent` and `accent-hover` as link text on raised; `on-contrast` on `contrast`; `danger` on base, raised and sunken; `success` on raised.
- Graphics 3:1 or more: `line` on raised and sunken (input borders); `focus` on base, raised and sunken.

On the dark themes the primary button label uses the base colour.

## Typography

Two families, self-hosted with Fontsource (`font-display: swap`):

- **Fraunces Variable** (weight and optical-size axes): `h1`, `h2` and the brand name. The base styles set `h1` and `h2` in it, so pages don't add a class. Optical sizing stays on `auto`.
- **Archivo Variable** (weight axis): everything else.
- Code-like values (the invitation link) use the system monospace stack; no extra font is loaded.

| Role | Tailwind | Family | Size | Line-height | Weight | Tracking |
| --- | --- | --- | --- | --- | --- | --- |
| H1 | `text-h1` on an `h1` | Fraunces | 1.875rem | 1.2 | 600 | -0.02em |
| H2 | `text-h2` on an `h2` | Fraunces | 1.375rem | 1.25 | 600 | -0.01em |
| Brand | `font-serif text-h3` | Fraunces | 1.125rem | 1.3 | 600 | 0 |
| H3 | `text-h3` | Archivo | 1.125rem | 1.3 | 600 | 0 |
| Body | `text-body` | Archivo | 1rem | 1.55 | 400 | 0 |
| Body small | `text-body-sm` | Archivo | 0.875rem | 1.5 | 400 | 0 |
| Label | `text-label` | Archivo | 0.875rem | 1.4 | 600 | 0 |
| Caption | `text-caption` | Archivo | 0.8125rem | 1.45 | 400 | 0 |

Tailwind's default size scale is removed (`--text-*: initial`), so only these roles exist. Labels and text are in natural case; nothing is set in capitals. Inputs are always 16px so iOS does not zoom. Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`, long copy is capped with `max-w-prose`. Changing numbers and dates use `tabular-nums`; dates go through `Intl.DateTimeFormat`.

## Layout

- **8px grid.** `--spacing` is 0.5rem, so `p-1` is 8px, `p-2` is 16px, `p-0.5` is 4px. Controls are at least 44px tall (`min-h-5.5`).
- **Signed-out screens** (`AuthLayout`): a header with the brand and the Theme button, one card centred on the page (up to 28rem wide), and a one-line tagline under it. The same layout on phones.
- **Signed-in screens**: a header with the brand, Theme button, avatar and Log Out, above a 1px line; content in a single column up to 48rem (`max-w-3xl`).
- Safe-area insets are applied to `body`.

## Elevation & Depth

The app is flat. Surfaces are told apart by colour tier and thin borders:

- **Page** on `base`, **cards** on `raised` with a 1px `line-soft` border (`card` utility), **inputs and wells** on `sunken` with a 1px `line` border.
- Only things that float over the page get a shadow: the theme menu (`popover` utility). Cards never do.

## Shapes

- Radii: 3px (`rounded-sm`, swatches), 6px (`rounded-md`, inputs and buttons), 10px (`rounded-lg`, cards), full (avatar).
- Dividers are a plain 1px `hr` in `line-soft`.

## Components

All shared pieces are in [`frontend/src/components/ui.jsx`](frontend/src/components/ui.jsx).

### Buttons

`<Button variant="primary|secondary" size="md|sm" busy>`. Primary is a flat accent fill and the one main action on a screen; secondary is an outline that fills with `raised` on hover. Labels are in Title Case and name the action (“Create Link”, not “Submit”). While `busy`, the button shows a `Spinner`, sets `aria-busy` and refuses a second submit; its label ends with an ellipsis (“Signing In…”).

### Inputs and fields

`<Field id label hint error>` wraps a control with the class `field`. The label is a plain `<label htmlFor>` in `text-label`. Hints and errors sit under the control and are linked with `aria-describedby` (`describedBy()` in `lib/forms.js`). Errors appear in `danger`, say how to fix the problem, and on submit the first invalid field gets focus. Read-only fields drop the well and use `fg-muted`. Email inputs set `spellCheck={false}`, `autoCapitalize="none"` and `inputMode="email"`; placeholders show an example and end with “…”.

### Cards and alerts

`<Card>` is a flat `section`; label it with `aria-labelledby`. `<Alert>` is the form-level error (`role="alert"`), mounted inside `AnimatePresence`.

### Loading

`<Spinner>` is a small turning ring, always next to text that says what is loading (“Checking your invitation…”), inside a `role="status"` element. It is decorative (`aria-hidden`).

### Theme picker

`ThemeSwitcher`: a disclosure button (`aria-expanded`) opening a menu of native radios. Arrow keys preview themes live; Escape returns focus to the button; Tab-out or a click outside closes it. Swatches read each theme's real variables by setting `data-theme` on the swatch itself. The choice is saved in `localStorage` under `tablegame.theme`, applied before first paint, synced across tabs, and copied into `<meta name="theme-color">`. A saved id that no longer exists falls back to Midnight.

### Motion (motion.dev)

The app is wrapped in `<MotionConfig reducedMotion="user">`: with the OS setting “reduce motion”, movement snaps into place.

- Route change: the page fades and lifts 6px in, fades out in 120ms (`AnimatePresence mode="wait"` keyed by path).
- Cards on a page arrive one after another (`Stagger`, 60ms apart).
- Buttons shrink to 98% while pressed.
- Errors, the invite result and the “Copied” label fade and slide 4–8px.
- Theme picker: the selected highlight slides between options (`layoutId`).
- The spinner turns only while something is loading. Nothing else loops.

Only `transform` and `opacity` animate.

## Do's and Don'ts

- Do use the role tokens (`bg-raised`, `text-fg-muted`). Don't write hex values or Tailwind default colours in components; the defaults are removed.
- Do keep one primary button per screen.
- Do let `h1` and `h2` take the serif from the base styles. Don't use the serif for labels, buttons or body text.
- Don't add texture, grain, stamps, ornaments, rotation, gradients or shadows on cards to app screens.
- Don't bring back the retired Steampunk look or desert orange.
- Don't add a third style within a layer, and don't start a new layer until it has a row in **Style layers**.
- Do test a new screen in all five themes, two light and three dark.
- Do give every interactive element a visible `:focus-visible` outline in `focus`. Don't remove outlines.
- Don't animate layout properties or `box-shadow`; animate `transform` and `opacity`.
- Don't add autoplaying loops. The spinner turns only while work is in progress.
- Do keep text selectable, and keep the brand name in `translate="no"`.
- All art is original. Don't use any real brand's logo, characters or artwork, and don't use D&D branding.
