---
version: alpha
name: TableGame — Glass & Grit
description: |
  A virtual tabletop that feels like a game launcher at night. Dark Glass leads: one smoky glass pane per screen, lit from behind by a soft beam and a glow, with a bright top edge. Punk Grunge is the accent: film grain and photocopy toner blotches in the backdrop, condensed poster capitals for titles and one worn rubber stamp per screen. The brand mark is a twenty-sided die in Synthwave colours, the same in every theme. Forms, text and lists stay plain and solid. Five colour themes share every token name; the default is Smoked Quartz. Colours below are Smoked Quartz; the other four themes are listed under Colors.

colors:
  primary: "#7cc2ff"
  base: "#0b0e16"
  raised: "#191c24"
  sunken: "#07090e"
  line: "#797a7f"
  line-soft: "#2f323a"
  fg: "#edf1fa"
  fg-muted: "#999da6"
  fg-strong: "#f5f7fc"
  contrast: "#263a6e"
  on-contrast: "#ffffff"
  accent: "#7cc2ff"
  accent-hover: "#94cdff"
  on-accent: "#0b0e16"
  link: "#7cc2ff"
  danger: "#ff8a80"
  success: "#7ddc8a"
  focus: "#7cc2ff"
  brand-pink: "#ff3ea5"
  brand-violet: "#6b2fb3"
  brand-cyan: "#01cdfe"

typography:
  h1:
    fontFamily: Archivo Variable
    fontSize: 2rem
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: 0.01em
  h2:
    fontFamily: Archivo Variable
    fontSize: 1.5rem
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: 0.01em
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
  brand:
    fontFamily: Audiowide
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: 0.08em
  brand-lg:
    fontFamily: Audiowide
    fontSize: 1.75rem
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: 0.08em
  stamp:
    fontFamily: Archivo Variable
    fontSize: 0.875rem
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: 0.1em

rounded:
  sm: 3px
  md: 6px
  lg: 14px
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
  glass-card:
    backgroundColor: "{colors.base}"
    textColor: "{colors.fg}"
    rounded: "{rounded.lg}"
    padding: 24px
  glass-lit-edge:
    backgroundColor: "{colors.accent}"
    height: 1px
  card:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.fg}"
    rounded: "{rounded.lg}"
    padding: 24px
  card-border:
    backgroundColor: "{colors.line-soft}"
    height: 1px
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
  button-danger:
    textColor: "{colors.danger}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 8px 16px
    height: 44px
  dialog:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.fg}"
    rounded: "{rounded.lg}"
    padding: 24px
  lang-toggle:
    textColor: "{colors.fg-muted}"
    typography: "{typography.caption}"
    rounded: "{rounded.md}"
    padding: 4px
    height: 44px
  lang-toggle-selected:
    backgroundColor: "{colors.contrast}"
    textColor: "{colors.on-contrast}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: 0 8px
  role-badge:
    textColor: "{colors.fg-muted}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: 0 8px
  role-badge-master:
    textColor: "{colors.fg-strong}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: 0 8px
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
    textColor: "{colors.link}"
    typography: "{typography.body-sm}"
  stamp:
    backgroundColor: "{colors.base}"
    textColor: "{colors.accent}"
    typography: "{typography.stamp}"
    rounded: "{rounded.sm}"
    padding: 4px 10px
  avatar:
    backgroundColor: "{colors.contrast}"
    textColor: "{colors.on-contrast}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
    size: 32px
  brand-wordmark:
    textColor: "{colors.fg-strong}"
    typography: "{typography.brand}"
  logo-die:
    backgroundColor: "{colors.brand-violet}"
  logo-die-sun:
    backgroundColor: "{colors.brand-pink}"
  logo-die-edge:
    backgroundColor: "{colors.brand-cyan}"
    height: 2px
---

## Overview

TableGame is where a game master and players meet to run campaigns. It should feel like opening a game launcher at night: dark, lit from behind, a little rough at the edges, and instantly recognisable by its die.

- **Lead style: Dark Glass** (style 40 in the Design Reference). One smoky glass pane per screen floats over a backdrop with a soft light beam from above, a glow in the accent colour behind the brand and a pool of the Contrast colour at the bottom. The pane has a bright top edge in the accent, as if the light catches it.
- **Accent style: Punk Grunge** (style 6). Film grain and photocopy toner blotches in the backdrop, condensed heavy capitals for page titles, and one worn rubber stamp per screen on the edge of the glass pane.
- **Brand: a d20 in Synthwave colours** (style 18, used only for the mark). Pink to violet faces, neon cyan rim, a striped sunset sun on the front face. It never changes with the theme.
- **Content stays plain.** Forms, body text, lists and results sit on solid surfaces in a plain sans. Glass and grunge never touch them.

History: on 2026-12-21 this replaced a Steampunk look with desert orange (too heavy) and then a quiet serif look (too generic).

Tokens live in [`frontend/src/index.css`](frontend/src/index.css). Theme names live in [`frontend/src/theme/themes.js`](frontend/src/theme/themes.js), and the boot script in [`frontend/index.html`](frontend/index.html) repeats the ids so the saved theme applies before first paint. The logo is [`frontend/src/components/Logo.jsx`](frontend/src/components/Logo.jsx), with a static copy in [`frontend/public/favicon.svg`](frontend/public/favicon.svg).

### Style layers

TableGame will have many kinds of pages, so each part of the app (a layer) can have its own look. The two-style limit applies inside each layer, not to the app as a whole; the Synthwave die is the brand mark and appears in every layer. All layers share the five colour themes, the tokens and the body font (Archivo), so the app still reads as one product. A layer may bring its own display face for headings.

| Layer | Screens | Styles |
| --- | --- | --- |
| App | Sign-in, invitations, lobby, settings, table tools | Dark Glass leading, Punk Grunge as the accent (everything in this file) |
| Story and lore | Campaign lore, world and character pages | Romantasy, or Gothic for darker campaigns |

The story and lore layer has no tokens or components yet. Before a new layer gets its first screen, add it to this table with its style pair.

## Colors

`primary` in the front matter is an alias of `accent` for tools that expect it; the code uses `accent`.

Every theme defines the same roles as `--tg-*` CSS variables under `[data-theme='<id>']`. Tailwind reads them through `@theme inline`, so `bg-raised` or `text-accent` follows the active theme. Components never contain a hex value.

| Role (Design Reference) | Tokens | Tailwind | Use |
| --- | --- | --- | --- |
| Color 1, Base | `base`, `raised`, `sunken` | `bg-base`, `bg-raised`, `bg-sunken` | Page and glass tint, solid cards, inputs and wells |
| Color 2, Structure | `fg`, `fg-muted`, `fg-strong`, `line`, `line-soft` | `text-fg`, `text-fg-muted`, `text-fg-strong`, `border-line` | Text, headings, borders, dividers, the glass edge |
| Color 3, Contrast | `contrast`, `contrast-light`, `contrast-dark`, `on-contrast` | `bg-contrast`, `text-on-contrast` | The backdrop beam and pool, the avatar, theme swatches |
| Accent | `accent`, `accent-hover`, `on-accent`, `link` | `bg-accent`, `text-on-accent`, `text-link` | The one main action, the glow, the lit glass edge, the stamp, links |
| States | `danger`, `success`, `focus` | `text-danger`, `outline-focus` | Errors, confirmations, focus rings |
| Brand | `--brand-pink`, `--brand-violet`, `--brand-deep`, `--brand-lavender`, `--brand-light`, `--brand-cyan` | — | The d20 only. Fixed in every theme. |

`link` equals `accent` on the dark themes. On Frost the accent is too light for text on glass, so links use its deeper shade.

### The five themes

Base, Structure, Contrast and Accent come straight from a Design Reference palette. Raised, sunken, line, muted and the state colours are mixes of those, measured for contrast.

| Theme | Palette | Scheme | base | fg | contrast | accent | Glass | Mood |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `smoked-quartz` (default) | 52 Smoked Quartz | dark | `#0b0e16` | `#edf1fa` | `#263a6e` | `#7cc2ff` | base at 60% | Ice blue on smoked glass |
| `outrun` | 29 Outrun Dusk | dark | `#120a2a` | `#f7eeff` | `#6b2fb3` | `#ff3ea5` | base at 60% | Hot pink on violet night, the logo's own colours |
| `midnight` | 34 Polar Night | dark | `#0a0e22` | `#eef1ff` | `#4c3bb8` | `#45f0a9` | base at 60% | Mint on deep navy |
| `acid` | 16 Acid Flyer | dark | `#111111` | `#f2f2f2` | `#4a4a4a` | `#c6ff00` | base at 60% | Acid lime on soot, the loudest grunge |
| `frost` | 49 Pearl Frost | light | `#eceefb` | `#1d2145` | `#b7b2f2` | `#6a4df4` | raised at 65% | Violet on pearl, the light theme |

The full set per theme (raised, sunken, line, muted, strong, contrast light/dark, on-colours, link, danger, success, focus, glass values) is in `index.css`.

### Contrast

Measured for all five themes with the WCAG 2 formula; every pair passes:

- Text 4.5:1 or more: `fg` and `fg-muted` on base, raised, sunken **and on the glass over the brightest point of the backdrop** (glow, beam, pool and grain at full strength); `fg-strong` on raised; `on-accent` on `accent` and `accent-hover`; `link` on raised and on glass; `on-contrast` on `contrast`; `danger` on base, raised, sunken and glass; `success` on raised.
- Graphics 3:1 or more: `line` on raised and sunken (input borders); `focus` on base, raised, sunken and glass.

The backdrop strengths that the check assumes are written next to them in `index.css` (glow 35%, beam 22%, pool 60%, grain 12%). Raise them only after measuring again. On the dark themes the primary button label uses the base colour.

## Typography

Two families plus one display face, self-hosted with Fontsource (`font-display: swap`):

- **Archivo Variable** (weight and width axes): everything. Page and section titles (`h1`, `h2`) are condensed poster capitals: width 75%, weight 800, `text-transform: uppercase` (the copy itself stays in natural case). The stamp uses the same treatment at label size.
- **Audiowide**: the wordmark “Table Game” only, in capitals with 0.08em tracking.
- Code-like values (the invitation link) use the system monospace stack; no extra font is loaded.

| Role | Tailwind | Size | Line-height | Weight | Tracking | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| H1 | `text-h1` on an `h1` | 2rem | 1.05 | 800 | 0.01em | Condensed capitals |
| H2 | `text-h2` on an `h2` | 1.5rem | 1.1 | 800 | 0.01em | Condensed capitals |
| H3 | `text-h3` | 1.125rem | 1.3 | 650 | 0 | |
| Body | `text-body` | 1rem | 1.55 | 400 | 0 | |
| Body small | `text-body-sm` | 0.875rem | 1.5 | 400 | 0 | |
| Label | `text-label` | 0.875rem | 1.4 | 600 | 0 | |
| Caption | `text-caption` | 0.8125rem | 1.45 | 400 | 0 | |
| Brand | `font-display text-brand` | 1rem | 1.2 | 400 | 0.08em | Audiowide, header |
| Brand large | `font-display text-brand-lg` | 1.75rem | 1.1 | 400 | 0.08em | Audiowide, signed-out screens |

Tailwind's default size scale is removed (`--text-*: initial`), so only these roles exist. Inputs are always 16px so iOS does not zoom. Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`, long copy is capped with `max-w-prose`. Changing numbers and dates use `tabular-nums`; dates go through `Intl.DateTimeFormat`.

## Layout

- **8px grid.** `--spacing` is 0.5rem, so `p-1` is 8px, `p-2` is 16px, `p-0.5` is 4px. Controls are at least 44px tall (`min-h-5.5`).
- **Signed-out screens** (`AuthLayout`): the Theme button top right; in the centre the glowing d20 and wordmark, a one-line tagline, then the glass card (up to 28rem wide). The glow in the backdrop sits behind the die.
- **Signed-in screens**: a glass header bar with the small die and wordmark, Theme button, avatar and Log Out; content in a single column up to 48rem (`max-w-3xl`). The header is not sticky, so it never slides over the glass hero card.
- Safe-area insets are applied to `body`.

## Elevation & Depth

- **Backdrop** (`body::before`): beam, glow and pool, blurred, fixed behind everything. **Grain and toner** (`body::after`): noise and blotches on top of the backdrop and under the content. Both disappear under `prefers-contrast: more`.
- **Glass** (`glass` utility): the base tint at the theme's alpha, `blur(20px) saturate(140%)`, a 1px edge, a 1px inner highlight on top and a soft shadow. `lit-edge` adds the accent rim on the hero card. Without `backdrop-filter` support, or with `prefers-reduced-transparency`, the glass becomes its solid tint; with `prefers-contrast: more`, solid with a `fg` border.
- **Solid** (`card` utility): `raised` with a 1px `line-soft` border, no shadow. Inputs are always solid `sunken`, even inside glass.
- **Popover** (`popover` utility): the theme menu is a solid card with a shadow, so it is never glass over glass.

Rules from the Glass catalog that apply here: glass is the floating layer and content stays solid; one glass layer at a time (no glass on glass); two glass surfaces per screen at most (the header bar and the hero card); never animate the blur.

## Shapes

- Radii: 3px (`rounded-sm`, swatches and stamps), 6px (`rounded-md`, inputs and buttons), 14px (`rounded-lg`, cards and glass), full (avatar).
- **The d20**: a flat icosahedron view in a 100 × 100 box: a pointy-top hexagon, the front face as an upright triangle, nine faces around it shaded as if lit from above. 96px on signed-out screens with a pink neon glow (`logo-glow`), 32px in the header, 64px on the loading screen.
- **Stamp**: double-ruled, rotated a few degrees, worn by a noise mask, half over the top edge of the glass card.
- Dividers are a plain 1px `hr` in `line-soft`.

## Components

All shared pieces are in [`frontend/src/components/ui.jsx`](frontend/src/components/ui.jsx).

### Brand and logo

`<Brand size="sm|lg" rolling>` is the d20 plus the wordmark. `<Logo size rolling>` is the die alone; it is decorative (`aria-hidden`), because the name is always written next to it or the screen says what is happening. The die winds into place once on mount and rolls while `rolling` is set: during sign-in, while an invitation loads or is accepted, and on the loading screen.

### Cards and stamps

`<Card glass>` is the screen's one hero pane (glass plus lit edge); `<Card>` without `glass` is solid, for content. Label each with `aria-labelledby`. `<Stamp>` sits on the hero card's top edge, one per screen, with a different rotation on each screen. It is `aria-hidden` and repeats something the page already says (“Invite only”, “By invitation”, “Session zero”).

### Buttons

`<Button variant="primary|secondary|danger" size="md|sm" busy>`. Primary is a flat accent fill and the one main action on a screen; secondary is an outline that fills with `raised` on hover; danger is a `danger` outline, only for actions that delete or remove, and always behind a confirm dialog. `<ButtonLink to>` is a router link with the same looks, for navigation (“New Table”, “Table Settings”, “Cancel”). Labels are in Title Case and name the action (“Create Link”, not “Submit”). While `busy`, the button shows a `Spinner`, sets `aria-busy` and refuses a second submit; its label ends with an ellipsis (“Signing In…”).

### Layouts

`AuthLayout` frames the signed-out screens (big glowing brand, one glass card). `AppShell` frames the signed-in ones: the glass header bar (brand linking home, theme picker, avatar, Log Out) over a centred column; its `busy` rolls the die while the page loads. Each signed-in screen has one glass hero card, then solid cards.

### Lists, avatars and roles

Lists of things (tables, people, invitations) are solid: a table on Your Tables is a `card` that is one big link, and people and invitations are rows divided by `line-soft`. `<Avatar name>` is the initial on `contrast`, decorative, always beside the name. `<RoleBadge role>` is a pill: “Game master” with an `accent` edge and `fg-strong` text, “Player” with a `line` edge and `fg-muted` text. Roles belong to a table, never to the account.

### Confirm dialog

`ConfirmDialog` asks before anything that can't be undone (delete a table, remove a player, leave a table). It is a native modal `<dialog>`: solid (`card popover`, never glass, because it floats over the glass hero), with the page dimmed by `base` at 80%. Cancel takes focus first; Escape cancels; the confirm button is `danger` and names the action (“Delete Table”). Errors show inside the dialog as an `Alert`.

### Inputs and fields

`<Field id label hint error>` wraps a control with the class `field`. The label is a plain `<label htmlFor>` in `text-label`. Hints and errors sit under the control and are linked with `aria-describedby` (`describedBy()` in `lib/forms.js`). Errors appear in `danger`, say how to fix the problem, and on submit the first invalid field gets focus. Read-only fields drop the well and use `fg-muted`. Email inputs set `spellCheck={false}`, `autoCapitalize="none"` and `inputMode="email"`; placeholders show an example and end with “…”.

`<Alert>` is the form-level error (`role="alert"`), mounted inside `AnimatePresence`.

### Theme picker

`ThemeSwitcher`: a disclosure button (`aria-expanded`) opening a solid menu of native radios. Arrow keys preview themes live; Escape returns focus to the button; Tab-out or a click outside closes it. Swatches read each theme's real variables by setting `data-theme` on the swatch itself. The choice is saved in `localStorage` under `tablegame.theme`, applied before first paint, synced across tabs, and copied into `<meta name="theme-color">`. A saved id that no longer exists falls back to Smoked Quartz.

### Language toggle

`LangToggle`, the same switch as the portfolio: `EN | PT-BR` as two toggle buttons (`aria-pressed`) in a group named “Language” / “Idioma”, beside the theme picker on every screen. The current language sits on one `contrast` highlight that slides between the buttons (`layoutId`). Each label carries its own `lang` and its full name as a `title`.

- **First visit:** the browser’s language decides. Portuguese of any region gets PT-BR, everything else EN. A choice made with the toggle is saved in `localStorage` under `tablegame.locale`, always wins, and syncs across tabs.
- **Before first paint:** the boot script in `index.html` sets `<html lang>`, so the very first request already asks for the right language.
- **Everything follows `<html lang>`:** screen readers, hyphenation, dates (`Intl.DateTimeFormat`) and the `Accept-Language` header. Laravel answers in the same language: its own messages and validation in `backend/lang/pt_BR`, and the predefined rule system’s description. Data the API returns is refetched when the language changes.
- **Copy:** lives in `frontend/src/i18n/messages/en.json` and `pt-BR.json`, with the same keys in both. Use `t('key', { name })` from `useLocale()`, never a literal string in a component. Plurals are objects with `one` / `other` (and `zero` when it reads better). A placeholder can be JSX, such as a `<bdi>` name or a `<Link>`. English buttons and headings use Title Case. Portuguese uses sentence case (“Criar mesa”, “Suas mesas”). Poster titles are capitals in both through CSS.
- **Never translated:** the wordmark, the theme names, the rule system’s name and its licence attribution.

### Motion (motion.dev)

The app is wrapped in `<MotionConfig reducedMotion="user">`: with the OS setting “reduce motion”, movement snaps into place.

- Route change: the page fades and lifts 6px in, fades out in 120ms (`AnimatePresence mode="wait"` keyed by path).
- Cards on a page arrive one after another (`Stagger`, 60ms apart).
- The d20 winds in with a spring on mount and rolls only while something is loading.
- Buttons shrink to 98% while pressed.
- Errors, the invite result and the “Copied” label fade and slide 4–8px.
- Theme picker: the selected highlight slides between options (`layoutId`).

Only `transform` and `opacity` animate. The backdrop is static.

## Do's and Don'ts

- Do use the role tokens (`bg-raised`, `text-fg-muted`, `text-link`). Don't write hex values or Tailwind default colours in components; the defaults are removed. The only fixed colours are the `--brand-*` variables, and only the logo uses them.
- Do keep one primary button per screen.
- Do keep glass to the floating layer: the header bar and one hero card per screen. Don't put glass on glass, on lists or on long text, and don't make inputs glass.
- Do keep grunge in the backdrop, the poster titles and one stamp per screen. Don't add grain, rotation or worn masks to forms, body text or navigation.
- Don't raise the backdrop glow, beam, pool or grain without measuring text on glass again.
- Don't recolour the d20 per theme, and don't use Audiowide for anything but the wordmark.
- Don't bring back the retired Steampunk look or desert orange.
- Don't add a third style within a layer, and don't start a new layer until it has a row in **Style layers**.
- Do test a new screen in all five themes (four dark, one light) and with reduced transparency and more contrast turned on.
- Do give every interactive element a visible `:focus-visible` outline in `focus`. Don't remove outlines.
- Don't animate layout properties, `box-shadow` or the blur; animate `transform` and `opacity`.
- Don't add autoplaying loops. The die rolls only while work is in progress.
- Do keep text selectable, and keep the brand name in `translate="no"`.
- Do put every new string in both message files. Don't write interface copy as a literal in a component, and don't send the server text it would have to translate without a key in `backend/lang/pt_BR.json`.
- All art is original. Don't use any real brand's logo, characters or artwork, and don't use D&D branding.
