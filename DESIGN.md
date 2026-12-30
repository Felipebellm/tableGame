---
version: alpha
name: TableGame — Arcane Relic
description: |
  A virtual tabletop that feels like opening a relic case at night. Future Medieval leads: carved capitals for titles, gilded ornament lines, a framed hero panel with corner ornaments and a nameplate, a heraldic sigil for every table, crests for roles and token-style avatars. Dark Glass is the accent, the 'future' half: the header bar and the hero panel are smoky glass over a lit backdrop, and the d20 sits in a gilded arch with a neon glow. The brand mark is a twenty-sided die in Synthwave colours, the same in every theme. Forms, text and lists stay plain and solid. Five colour themes share every token name; the default is Smoked Quartz. Colours below are Smoked Quartz; the other four themes are listed under Colors.

colors:
  primary: "#f0c060"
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
  ornament: "#d4b06a"
  accent: "#f0c060"
  accent-hover: "#f5cf80"
  on-accent: "#0b0e16"
  link: "#f0c060"
  danger: "#ff8a80"
  success: "#7ddc8a"
  focus: "#f0c060"
  brand-pink: "#ff3ea5"
  brand-violet: "#6b2fb3"
  brand-cyan: "#01cdfe"

typography:
  h1:
    fontFamily: Cinzel Variable
    fontSize: 2rem
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: 0.02em
  h2:
    fontFamily: Cinzel Variable
    fontSize: 1.375rem
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: 0.02em
  card-title:
    fontFamily: Cinzel Variable
    fontSize: 1.125rem
    fontWeight: 700
    lineHeight: 1.3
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
  plaque:
    fontFamily: Cinzel Variable
    fontSize: 0.8125rem
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: 0.14em
  rubric:
    fontFamily: Archivo Variable
    fontSize: 0.8125rem
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0.08em

rounded:
  sm: 2px
  md: 3px
  lg: 4px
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
  glass-card:
    backgroundColor: "{colors.base}"
    textColor: "{colors.fg}"
    rounded: "{rounded.lg}"
    padding: 24px
  glass-lit-edge:
    backgroundColor: "{colors.ornament}"
    height: 1px
  frame-rule:
    backgroundColor: "{colors.ornament}"
    height: 1px
  frame-corner:
    backgroundColor: "{colors.ornament}"
    size: 48px
  section-title:
    textColor: "{colors.fg-strong}"
    typography: "{typography.h2}"
  card-title:
    textColor: "{colors.fg-strong}"
    typography: "{typography.card-title}"
  rubric:
    textColor: "{colors.ornament}"
    typography: "{typography.rubric}"
  sigil:
    backgroundColor: "{colors.contrast}"
    textColor: "{colors.ornament}"
    size: 48px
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
    rounded: "{rounded.sm}"
    padding: 1px 4px
  role-badge-master:
    textColor: "{colors.fg-strong}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: 1px 4px
  role-crest-master:
    textColor: "{colors.ornament}"
    size: 12px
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
  plaque:
    backgroundColor: "{colors.base}"
    textColor: "{colors.ornament}"
    typography: "{typography.plaque}"
    rounded: "{rounded.sm}"
    padding: 2px 12px
  avatar:
    backgroundColor: "{colors.contrast}"
    textColor: "{colors.on-contrast}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
    size: 32px
  avatar-ring:
    backgroundColor: "{colors.ornament}"
    width: 1px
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

TableGame is where a game master and players meet to run campaigns. It should feel like an RPG, not a web tool: opening a relic case at night, with gilded frames, carved titles and heraldry, lit from behind like a game launcher, and instantly recognisable by its die.

- **Lead style: Future Medieval** (style 7 in the Design Reference, the one it names for fantasy and RPG products). Carved capitals (Cinzel) for titles, gilded ornament lines in the theme's `ornament` colour, and on each screen one hero panel framed like a manuscript page, with a double rule, corner ornaments and a nameplate on its top edge. Every table carries a heraldic sigil; roles carry crests (a crown for the game master, a shield for players); avatars look like tokens on a battle map; dividers have a small d20 in the middle. One relic motif, the die, sits in a gilded arch on the signed-out screens.
- **Accent style: Dark Glass** (style 40), the "future" half. The header bar and the hero panel are smoky glass over a backdrop with a soft light beam from above, a glow behind the brand and a pool of the Contrast colour at the bottom. The hero panel's top edge is gilded, as if the light catches it. A fine vellum grain sits over the backdrop.
- **Brand: a d20 in Synthwave colours** (style 18, used only for the mark). Pink to violet faces, neon cyan rim, a striped sunset sun on the front face. It never changes with the theme; its neon against the gold is the modern counterpart the style asks for.
- **Content stays plain.** Forms, body text, lists and results sit on solid surfaces in a plain sans (Archivo). Ornament frames the content; it never sits inside a form or a paragraph.

History: on 2026-12-21 this replaced a Steampunk look with desert orange (too heavy) and then a quiet serif look (too generic). On 2026-12-22 Future Medieval replaced Punk Grunge as the lead, because Glass & Grit still read as a generic web tool rather than an RPG app.

Tokens live in [`frontend/src/index.css`](frontend/src/index.css). Theme names live in [`frontend/src/theme/themes.js`](frontend/src/theme/themes.js), and the boot script in [`frontend/index.html`](frontend/index.html) repeats the ids so the saved theme applies before first paint. The logo is [`frontend/src/components/Logo.jsx`](frontend/src/components/Logo.jsx), with a static copy in [`frontend/public/favicon.svg`](frontend/public/favicon.svg). The ornaments (frame corners, divider, crests, arch, sigils) are in [`frontend/src/components/Ornaments.jsx`](frontend/src/components/Ornaments.jsx).

### Style layers

TableGame will have many kinds of pages, so each part of the app (a layer) can have its own look. The two-style limit applies inside each layer, not to the app as a whole; the Synthwave die is the brand mark and appears in every layer. All layers share the five colour themes, the tokens and the body font (Archivo), so the app still reads as one product. A layer may bring its own display face for headings.

| Layer | Screens | Styles |
| --- | --- | --- |
| App | Sign-in, invitations, lobby, settings, table tools | Future Medieval leading, Dark Glass as the accent (everything in this file) |
| Story and lore | Campaign lore, world and character pages | Romantasy, or Gothic for darker campaigns |

The story and lore layer has no tokens or components yet. Before a new layer gets its first screen, add it to this table with its style pair.

## Colors

`primary` in the front matter is an alias of `accent` for tools that expect it; the code uses `accent`.

Every theme defines the same roles as `--tg-*` CSS variables under `[data-theme='<id>']`. Tailwind reads them through `@theme inline`, so `bg-raised` or `text-ornament` follows the active theme. Components never contain a hex value.

| Role (Design Reference) | Tokens | Tailwind | Use |
| --- | --- | --- | --- |
| Color 1, Base | `base`, `raised`, `sunken` | `bg-base`, `bg-raised`, `bg-sunken` | Page and glass tint, solid cards, inputs and wells, the nameplate |
| Color 2, Structure | `fg`, `fg-muted`, `fg-strong`, `line`, `line-soft` | `text-fg`, `text-fg-muted`, `text-fg-strong`, `border-line` | Text, headings, borders, dividers, the glass edge |
| Color 3, Contrast | `contrast`, `contrast-light`, `contrast-dark`, `on-contrast` | `bg-contrast`, `text-on-contrast` | The backdrop beam and pool, avatars, the sigil field, theme swatches |
| Ornament | `ornament` | `text-ornament`, `stroke-ornament`, `bg-ornament` | Gilding: frame rules and corners, the gilded edge, dividers, the nameplate, rubrics, crests, sigil charges, avatar rings, the end of the title gradient |
| Accent | `accent`, `accent-hover`, `on-accent`, `link` | `bg-accent`, `text-on-accent`, `text-link` | The one main action, the backdrop glow, links |
| States | `danger`, `success`, `focus` | `text-danger`, `outline-focus` | Errors, confirmations, focus rings |
| Brand | `--brand-pink`, `--brand-violet`, `--brand-deep`, `--brand-lavender`, `--brand-light`, `--brand-cyan` | — | The d20 only. Fixed in every theme. |

`link` equals `accent` on the dark themes. On Frost the accent is too light for text on glass, so links use its deeper shade. The ornament is a metal (gold, brass or bronze) chosen to sit with each theme's accent; it is not from a Design Reference palette. Gilded lines use it at reduced strength (`--tg-gild` 55%, `--tg-gild-soft` 22%), and the relic glow at 30%.

### The five themes

Base, Structure, Contrast and Accent come straight from a Design Reference palette, with one exception: the default theme, Smoked Quartz, swaps its palette's ice blue for a bright gold accent (`#f0c060`, hover `#f5cf80`), so that on first load the buttons, links and focus ring match the gilded frames (changed on 2026-12-22). The accent gold is brighter and warmer than the ornament gold, so an action never looks like decoration. Raised, sunken, line, muted and the state colours are mixes of those, measured for contrast.

| Theme | Palette | Scheme | base | fg | contrast | accent | ornament | Glass | Mood |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `smoked-quartz` (default) | 52 Smoked Quartz, gold actions | dark | `#0b0e16` | `#edf1fa` | `#263a6e` | `#f0c060` | `#d4b06a` antique gold | base at 60% | Gold on smoked glass |
| `outrun` | 29 Outrun Dusk | dark | `#120a2a` | `#f7eeff` | `#6b2fb3` | `#ff3ea5` | `#ffc46b` sunset gold | base at 60% | Hot pink on violet night, the logo's own colours |
| `midnight` | 34 Polar Night | dark | `#0a0e22` | `#eef1ff` | `#4c3bb8` | `#45f0a9` | `#e2cc8f` pale brass | base at 60% | Mint on deep navy |
| `acid` | 16 Acid Flyer | dark | `#111111` | `#f2f2f2` | `#4a4a4a` | `#c6ff00` | `#d6c16a` tarnished brass | base at 60% | Acid lime on soot, the loudest theme |
| `frost` | 49 Pearl Frost | light | `#eceefb` | `#1d2145` | `#b7b2f2` | `#6a4df4` | `#7a5a1c` bronze | raised at 65% | Violet on pearl, the light theme |

The full set per theme (raised, sunken, line, muted, strong, contrast light/dark, on-colours, link, danger, success, focus, glass values) is in `index.css`.

### Contrast

Measured for all five themes with the WCAG 2 formula; every pair passes:

- Text 4.5:1 or more: `fg` and `fg-muted` on base, raised, sunken **and on the glass over the brightest point of the backdrop** (glow, beam, pool and grain at full strength); `fg-strong` on raised; `on-accent` on `accent` and `accent-hover`; `link` on raised and on glass; `on-contrast` on `contrast`; `danger` on base, raised, sunken and glass; `success` on raised.
- `ornament` as text (nameplate, rubrics): 9.4:1 on base and 8.3:1 on raised in Smoked Quartz, at least 9.1:1 on raised in the other dark themes, 5.5:1 on base and 5.9:1 on raised in Frost.
- The gilded title gradient runs from `fg-strong` to `ornament`, so every point of it passes 4.5:1.
- Graphics 3:1 or more: `line` on raised and sunken (input borders); `focus` on base, raised, sunken and glass; sigil charges (`ornament` on `contrast`) at least 4.9:1 on the dark themes and 3.2:1 in Frost.

The backdrop strengths that the check assumes are written next to them in `index.css` (glow 35%, beam 22%, pool 60%; grain 8% now, down from the 12% measured). The glow takes the accent colour, so the gold accent was measured again: `fg-muted` on glass over the brightest point is 4.68:1, gold links there 7.5:1, and `on-accent` on the gold button 11.4:1 (12.9:1 on hover). Raise them only after measuring again. On the dark themes the primary button label uses the base colour.

## Typography

Two families plus one display face, self-hosted with Fontsource (`font-display: swap`):

- **Cinzel Variable** (weight axis): titles only. Page and section titles (`h1`, `h2`), table names on cards, the nameplate and the avatar initial. Cinzel draws lowercase as small capitals, so titles read as carved capitals while the copy stays in natural case, with no `text-transform`. The page `h1` is gilded: `text-relic` shades it from `fg-strong` into `ornament`.
- **Archivo Variable**: everything else, from body and labels to buttons, inputs and rubrics. Rubrics (the rule system above a table name) are `rubric`: caption size, weight 600, uppercase with 0.08em tracking, in `ornament`.
- **Audiowide**: the wordmark "Table Game" only, in capitals with 0.08em tracking.
- Code-like values (the invitation link) use the system monospace stack; no extra font is loaded.

| Role | Tailwind | Size | Line-height | Weight | Tracking | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| H1 | `text-h1 text-relic` on an `h1` | 2rem | 1.15 | 700 | 0.02em | Cinzel, gilded |
| H2 | `text-h2` on an `h2` | 1.375rem | 1.2 | 700 | 0.02em | Cinzel |
| Card title | `font-title text-h3 font-bold` | 1.125rem | 1.3 | 700 | 0 | Cinzel, table names |
| H3 | `text-h3` | 1.125rem | 1.3 | 650 | 0 | Archivo |
| Body | `text-body` | 1rem | 1.55 | 400 | 0 | |
| Body small | `text-body-sm` | 0.875rem | 1.5 | 400 | 0 | |
| Label | `text-label` | 0.875rem | 1.4 | 600 | 0 | |
| Caption | `text-caption` | 0.8125rem | 1.45 | 400 | 0 | |
| Rubric | `rubric` | 0.8125rem | 1.4 | 600 | 0.08em | Uppercase, `ornament` |
| Nameplate | `plaque` | 0.8125rem | 1.4 | 700 | 0.14em | Cinzel, `ornament` |
| Brand | `font-display text-brand` | 1rem | 1.2 | 400 | 0.08em | Audiowide, header |
| Brand large | `font-display text-brand-lg` | 1.75rem | 1.1 | 400 | 0.08em | Audiowide, signed-out screens |

Tailwind's default size scale is removed (`--text-*: initial`), so only these roles exist. Inputs are always 16px so iOS does not zoom. Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`, long copy is capped with `max-w-prose`. Changing numbers and dates use `tabular-nums`; dates go through `Intl.DateTimeFormat`.

## Layout

- **8px grid.** `--spacing` is 0.5rem, so `p-1` is 8px, `p-2` is 16px, `p-0.5` is 4px. Controls are at least 44px tall (`min-h-5.5`).
- **Signed-out screens** (`AuthLayout`): the language and theme buttons top right; in the centre the d20 in its gilded arch, the wordmark and a one-line tagline, then the framed glass panel (up to 28rem wide). The backdrop glow sits behind the die.
- **Signed-in screens**: a glass header bar with a gilded bottom line, holding the small die and wordmark, the language and theme buttons, the avatar with the name (from `sm`) and Log Out; content in a single column up to 48rem (`max-w-3xl`). The header is not sticky, so it never slides over the glass hero panel.
- **Your Tables**: the framed hero panel, then the tables as a grid of tiles (two columns from `sm`), each with its sigil on the left.
- **A table**: the framed hero panel with the sigil beside the rubric and gilded title (the sigil hides below `sm`), a die divider, then solid cards for the party, the people and the invitations. The party card lists each character with its player, a small hit point bar and its conditions, for everyone at the table; a row links to the sheet only for its player and the game master, and the list keeps itself up to date while the tab is visible. Its buttons include the Rules Compendium for the table's system.
- **Compendium** (`/compendium`, then `/compendium/<system>` and `/compendium/<system>/<entry key>`): a "Compendium" link with the tome glyph in the header (the tome alone below `sm`). A system's page has the framed hero with the section switch (Spells, Classes, Species, Backgrounds, Feats, Equipment, Magic Items, Conditions, Rules: links with one sliding `contrast` highlight, like the language switch; they wrap on wide screens, and on phones the row scrolls the current one into view), the search field and, for spells, level, school and class filters, for magic items, type and rarity filters; tab, search and filters live in the URL. The results are one solid card: rows of name plus a muted line of details, two columns from `sm`, grouped under `rubric` headings (spell levels, feat types, equipment categories, kinds of rule); then a small Credits card with the licence attribution. An entry's page has the framed hero (nameplate = the kind, rubric = level and school or the system, gilded title), then solid cards: the stats as a label/value list, a die divider, the rules text; a class adds its level table (scrolls sideways, level column pinned), its spellcasting rules and subclasses; an equipment category, weapon property or mastery lists its items and the Eldritch Invocations feature its invocations, and the Metamagic feature its options. Text not yet in the reader's language carries a small language code ("EN") in lists and a notice on its page; a machine translation not yet reviewed carries a notice too. Pages use one `minmax(0, 1fr)` column so wide tables scroll inside their card. Distances from the data show in feet in English and metres in Portuguese (1.5 m per 5 ft), weights in pounds and kilograms (0.5 kg per lb), prices in GP and po.
- **Characters** (`/tables/<id>/characters/new` and `/tables/<id>/characters/<character id>`): the wizard has the framed hero with a numbered step list (a sliding highlight marks the current step, a check marks finished ones), then one solid card per step with Back, Next and Cancel. Choices are radio cards with a link to the compendium. The sheet has the framed hero (level, class and lineage as the rubric, the name as the title), then solid cards: Hit Points and Conditions, Spell Slots and Uses, Attacks, ability tiles, six combat tiles (two columns, three from `sm`), skills and spellcasting side by side from `sm`, proficiencies, the inventory, and features grouped by source. Only the player sees Rename and Delete; the game master sees a notice that they can change what happens in play but not the choices. In play: the hit point bar is `success` above half and `danger` from half down, always next to the numbers and a word (Bloodied, Dying, Stable, Dead); the dying panel is the one block with a `danger` edge. Anything that runs out is a counter row: name, when it returns, what is left (diamonds in `ornament` up to six, then a number with an amount to type), and 44px − and + buttons. Damage is a `danger` button; rests ask first in a `ConfirmDialog` with a gold button. Concentration sits under the hit points, behind a thin rule: the spell held as a link with its longest duration in caption and an End button, then a select to start another. Damage swaps that select for the save it asks for, a panel edged and tinted in `accent` with the DC as its title: a gold Roll the Save, and Kept It and Lost It for dice rolled at the table. How it went, or why the spell ended on its own, shows as an `accent` notice under the heading. A d20 the server rolls says so in the same kind of notice, with what changed it first (a Halfling's Luck) and Exhaustion taken off in the open ("Rolled 11, −2 for Exhaustion: 9"). The Speed tile lists, in caption and one per line, the Climb and Swim Speeds, each feature that raises it as a link with its distance, and heavy armor's penalty; a feature the armor or shield worn cancels is a line in the notes under the tiles. Attacks: one row per equipped weapon, the name and its reach or range on the left, the attack bonus and the damage on the right in semibold Archivo with tabular numbers (never Cinzel, whose small capitals make "1d8" hard to read); below `sm` the numbers go under the name. Inventory: five coin tiles, the weight against its limit (an `ornament` bar, `danger` when over), then two columns of items (weapons and armor, gear) with − and + buttons; Equipped, Edit and Unpack sit in the caption line. Adding from the rules and writing in an item open one panel at a time on `sunken`; every rulebook item has Buy and Add Free. An item with a name, note or bonus of its own asks before it goes. A magic item made from a weapon or armor asks "Made from" with a select before it is added; its row carries type and rarity in caption and, when it needs attunement, an Attuned checkbox and who can attune. Once an item needs attunement, an Attunement section under the weight counts the items attuned against the limit. Whatever an item changes on the sheet (an ability score, a save, Armor Class, the spell numbers) names the item as a link in a caption next to the number. Levels: the game master grants one from the sheet's hero (Grant Level, and Take Back for one not yet taken); the player then gets a gold Level Up button there and a gold hint in the party card. The level-up page (`/tables/<id>/characters/<character id>/level-up`) has the framed hero, a card with what the level brings (new features, numbers before → after), then one card per choice (hit points: fixed or a roll; subclass; feat with its increase or skills; fighting style) and a closing card whose button opens a confirm dialog, since a level is final. After it, the sheet shows a one-time notice with the hit points gained, a Class Resources card and a Level History card. Spells: a caster's sheet has a Spells card (cantrips and prepared spells by level, always-prepared spells with their source, a Wizard's spellbook, Magic Initiate's numbers) and, for the player, a link to the spells page: gold Choose Spells while choices are missing, a secondary Change Spells after. A line under the title lists what is still to choose. Each spell there is a chip on `sunken`: its name as a link, the R and C marks (Ritual, Concentration), and a Cast segment behind a thin rule when casting it spends or starts something; the spell held has an `accent` edge. The slots left are a muted line under the title. Cast works at once when there is one way to cast and nothing to lose. Otherwise a `ConfirmDialog` with a gold button lists the ways (slot levels, a feature's free use, Ritual) as radio rows with what is left on the right, spent ones disabled, then one line on the Concentration it starts or ends and, for a Sorcerer, an Extended Spell checkbox. What was cast shows as an `accent` notice under the list it was cast from. The game master adds and removes spells found in play from the spellbook section. The spells page (`/tables/<id>/characters/<character id>/spells`) has the framed hero with a filter field, then one solid card per choice (cantrips, spellbook, prepared, land, each Magic Initiate): checkbox rows grouped under `rubric` level headings, with a muted line of school, Ritual and Concentration and a "Read" link to the compendium in a new tab. Each card shows "x of y chosen"; once full, the other rows are disabled. Spells the player can't change (always prepared, found in play, known from the species) show checked and locked, with a tag saying why. A species with spells (Elf, Gnome and Tiefling lineages) gets its own card, titled with the lineage: Intelligence, Wisdom or Charisma as radio tiles, the spells it gives as plain rows (no checkbox) with how often each is cast without a slot, a High Elf's cantrip as a radio list, and a muted line with the spells later levels bring. The sheet's Spells card repeats it as a section with its DC and attack, and the level-up page lists a lineage spell among what the level brings. A closing card saves; the player may save with choices still open. Choices: what class features and species traits leave open (Divine or Primal Order, fighting style, weapon mastery, a species skill and feat, Expertise, tools, languages) has its own page (`/tables/<id>/characters/<character id>/choices`), and a new character goes straight to it. It follows the spells page: one solid card per choice, titled with the feature or trait it comes from and linking to it; radio cards for roles and feats, checkbox rows with "x of y chosen" for the rest, a weapon's mastery property as the muted line under its name. The sheet's Choices card sits right under the hero with a gold Make Choices button while something is missing, and moves down before the features, with a secondary Change Choices, once all is chosen. A skill with Expertise carries the word after its proficiency mark; languages are listed with the proficiencies. A Warlock's Eldritch Invocations are one more card there: checkbox rows with the one-line summary under each name; one that needs a cantrip or an Origin feat opens the choice under its row, indented behind a thin rule, as checkbox tiles (each tile ticked counts as one invocation), and a closing "At Later Levels" list names what is still locked, by level. Pact of the Tome adds a card to the spells page for its cantrips and rituals, and the spells an invocation casts without a slot are plain rows in a card of their own; the sheet's Spells card repeats both as sections. A Sorcerer's Metamagic options are a card of checkbox rows: the cost in Sorcery Points in semibold under the name, then the muted one-line summary; the sheet's Choices card repeats each option with its cost.
- Safe-area insets are applied to `body`.

## Elevation & Depth

- **Backdrop** (`body::before`): beam, glow and pool, blurred, fixed behind everything. **Vellum grain** (`body::after`): fine noise on top of the backdrop and under the content. Both disappear under `prefers-contrast: more`.
- **Glass** (`glass` utility): the base tint at the theme's alpha, `blur(20px) saturate(140%)`, a 1px edge, a 1px inner highlight on top and a soft shadow. `lit-edge` adds the gilded rim on the hero panel. Without `backdrop-filter` support, or with `prefers-reduced-transparency`, the glass becomes its solid tint; with `prefers-contrast: more`, solid with a `fg` border.
- **Frame** (`frame` utility plus `<FrameCorners>`): a 1px gilded rule inset 6px inside the hero panel and the confirm dialog, and a gilded bracket with a diamond on each corner. The rule uses `::after`; `lit-edge` uses `::before`.
- **Solid** (`card` utility): `raised` with a 1px `line-soft` border, no shadow. Inputs are always solid `sunken`, even inside glass.
- **Popover** (`popover` utility): the theme menu and the confirm dialog are solid cards with a shadow, so they are never glass over glass.
- **Relic glow** (`relic-glow`): a soft `ornament` glow around the arch and the hero sigil. The die keeps its pink neon (`logo-glow`).

Rules from the Glass catalog that apply here: glass is the floating layer and content stays solid; one glass layer at a time (no glass on glass); two glass surfaces per screen at most (the header bar and the hero panel); never animate the blur.

## Shapes

- Radii are nearly square, like carved panels: 2px (`rounded-sm`, swatches, the nameplate, role badges), 3px (`rounded-md`, inputs and buttons), 4px (`rounded-lg`, cards and glass), full (avatars).
- **The d20**: a flat icosahedron view in a 100 × 100 box: a pointy-top hexagon, the front face as an upright triangle, nine faces around it shaded as if lit from above. 88px on signed-out screens inside the arch with a pink neon glow, 32px in the header. `DieGlyph` is its outline at 14px, in `ornament`, for dividers.
- **The relic arch** (`RelicArch`): a pointed arch drawn as two gilded lines with a small cross at the apex, fading out toward the bottom, behind the die on the signed-out screens.
- **Frame corners**: a 48px gilded L-bracket (arms run 43px, so the draw-in reads when a panel opens) with a small inner bracket, a filled diamond and a dot at each end, mirrored for the four corners.
- **Nameplate** (`plaque`): a solid `base` plate with a gilded border, centred on the hero panel's top edge, its text flanked by two gilded diamonds.
- **Sigil**: a heater shield (48 × 56) with a `contrast` field, a gilded outline and an inner hairline. The division (plain, per pale, per bend, chief or chevron, shaded with `base`) and the charge (sword, key, sun, moon, tower or star, drawn as a gilded line) come from the table's id, so a table keeps its sigil when renamed and tables made one after another never share a charge.
- **Crests**: a crown for the game master, a shield for players, 12px, in front of the role name.
- **Tome** (`BookGlyph`): an open book with a ribbon, drawn as a line in the current text colour; the compendium's mark in the header link and on its system tiles.
- **Dividers** (`Rule`): two gilded lines fading out from a `DieGlyph` in the middle. Decorative (`aria-hidden`).

## Components

The shared pieces are in [`frontend/src/components/ui.jsx`](frontend/src/components/ui.jsx); the ornaments are in [`frontend/src/components/Ornaments.jsx`](frontend/src/components/Ornaments.jsx).

### Brand and logo

`<Brand size="sm|lg" rolling>` is the d20 plus the wordmark; at `lg` the die stands in the relic arch. `<Logo size rolling>` is the die alone; it is decorative (`aria-hidden`), because the name is always written next to it or the screen says what is happening. The die winds into place once on mount and rolls while `rolling` is set: during sign-in, while an invitation loads or is accepted, and while a signed-in page loads. A page that opens already loading fades the die in as it starts to roll.

### Cards and the nameplate

`<Card glass>` is the screen's one hero panel: glass, gilded edge, inset rule and corner ornaments. `<Card>` without `glass` is solid, for content. Label each with `aria-labelledby`. Section titles inside solid cards use `<SectionTitle id>`: an `h2` in Cinzel led by a small gilded diamond. `<Plaque>` is the nameplate on the hero panel's top edge, one per screen. It is `aria-hidden` and repeats something the page already says ("Invite only", "Game master", "Session zero", "3 tables"); its copy is under the `plaque` keys.

### Buttons

`<Button variant="primary|secondary|danger" size="md|sm" busy>`. Primary is a flat accent fill and the one main action on a screen; secondary is an outline that fills with `raised` on hover; danger is a `danger` outline, only for actions that delete or remove, and always behind a confirm dialog. Buttons stay plain: no ornament, no Cinzel. `<ButtonLink to>` is a router link with the same looks, for navigation ("New Table", "Table Settings", "Cancel"). Labels are in Title Case and name the action ("Create Link", not "Submit"). While `busy`, the button shows a `Spinner`, sets `aria-busy` and refuses a second submit; its label ends with an ellipsis ("Signing In…").

### Layouts

`AuthLayout` frames the signed-out screens (the die in its arch, the wordmark, one framed glass panel). `AppShell` frames the signed-in ones: the glass header bar with its gilded line (brand linking home, language and theme pickers, avatar, Log Out) over a centred column; its `busy` rolls the die while the page loads. Each signed-in screen has one framed glass hero panel, then solid cards.

### Tables, people and roles

- **Table tiles** on Your Tables are solid `card`s that are one big link: the sigil on the left, then the rubric (rule system), the name in Cinzel, up to two lines of description, and a line with the role badge and the player count. On hover the border turns gilded.
- **People and invitations** are rows divided by `line-soft`: the avatar, the name, and under it the role badge and the join date; actions (Remove, Cancel Link) on the right.
- `<Avatar name>` is a token: the initial in Cinzel on `contrast`, with a double gilded ring (`token`). Decorative, always beside the name.
- `<RoleBadge role>` is a near-square badge with its crest: "Game master" with a crown in `ornament`, a gilded edge and `fg-strong` text; "Player" with a shield, a `line` edge and `fg-muted` text. Roles belong to a table, never to the account.
- `<Sigil seed>` is decorative; the table's name is always written beside it.

### The map

- The Map page is the one screen that uses the whole window (`<AppShell wide>`). Its hero panel stays low: the map's name in `text-h2`, one line saying who sees it, and the game master's one primary button, "Show to Players".
- `MapViewer` is a solid `card`, never glass, filled with `sunken` around the picture. It starts with the whole map in view. The zoom buttons sit on it in a small solid `card popover`, 44px each.
- Grid lines are drawn twice, `base` at 45% under `fg` at 60%, so they show on dark and on light pictures in every theme. They keep their width at any zoom.
- The game master's settings are beside the map from `lg` up, so the grid is seen while it is being fitted. Changes show there at once and reach players when saved. The map is sticky there, because the settings are longer than the window.
- The ready-made maps are pictures to press: preview, name and squares. They come before the form for your own image, because one press is quicker than finding a file.
- **Tokens** are round, one letter in Cinzel (and the number: "Goblin 2" is G2). Characters use `contrast` with an `ornament` ring, your own a thicker `accent` ring. The game master's use one of eight token colours with a white ring. A selected one has a thick `fg-strong` ring. A `base` edge outside every ring makes it show on any picture.
- The token colours (`--token-red` and so on) are the only colours besides the logo's that don't follow the theme, so "the red one" is red for everyone. White on each is at least 5.4:1. They are only for tokens.
- Rings, names and focus outlines keep their size on the screen at any zoom (`--map-zoom`). Names show once a square is 28px wide; before that, on the token pointed at, focused or selected.
- A token can be dragged, moved with the arrow keys, or selected and moved with the four arrow buttons, so nobody has to drag. The squares it will land on are outlined while it is held.
- Removing a token doesn't ask first: it happens all the time in a fight, and making another takes seconds.

### Confirm dialog

`ConfirmDialog` asks before anything that can't be undone (delete a table, remove a player, leave a table). It is a native modal `<dialog>`: solid (`card popover`, never glass, because it floats over the glass hero), framed like the hero panel (inset rule and corner ornaments), with the page dimmed by `base` at 80%. Its title is an `h2` in Cinzel. Cancel takes focus first; Escape cancels; the confirm button is `danger` and names the action ("Delete Table"). Errors show inside the dialog as an `Alert`.

### Inputs and fields

`<Field id label hint error>` wraps a control with the class `field`. The label is a plain `<label htmlFor>` in `text-label`. Hints and errors sit under the control and are linked with `aria-describedby` (`describedBy()` in `lib/forms.js`). Errors appear in `danger`, say how to fix the problem, and on submit the first invalid field gets focus. Read-only fields drop the well and use `fg-muted`. Email inputs set `spellCheck={false}`, `autoCapitalize="none"` and `inputMode="email"`; placeholders show an example and end with "…".

`<Alert>` is the form-level error (`role="alert"`), mounted inside `AnimatePresence`.

### Theme picker

`ThemeSwitcher`: a disclosure button (`aria-expanded`) opening a solid menu of native radios. Arrow keys preview themes live; Escape returns focus to the button; Tab-out or a click outside closes it. Swatches read each theme's real variables by setting `data-theme` on the swatch itself. The choice is saved in `localStorage` under `tablegame.theme`, applied before first paint, synced across tabs, and copied into `<meta name="theme-color">`. A saved id that no longer exists falls back to Smoked Quartz.

### Language toggle

`LangToggle`, the same switch as the portfolio: `EN | PT-BR` as two toggle buttons (`aria-pressed`) in a group named “Language” / “Idioma”, beside the theme picker on every screen. The current language sits on one `contrast` highlight that slides between the buttons (`layoutId`). Each label carries its own `lang` and its full name as a `title`.

- **First visit:** the browser’s language decides. Portuguese of any region gets PT-BR, everything else EN. A choice made with the toggle is saved in `localStorage` under `tablegame.locale`, always wins, and syncs across tabs.
- **Before first paint:** the boot script in `index.html` sets `<html lang>`, so the very first request already asks for the right language.
- **Everything follows `<html lang>`:** screen readers, hyphenation, dates (`Intl.DateTimeFormat`) and the `Accept-Language` header. Laravel answers in the same language: its own messages and validation in `backend/lang/pt_BR`, and the predefined rule system’s description. Data the API returns is refetched when the language changes.
- **Copy:** lives in `frontend/src/i18n/messages/en.json` and `pt-BR.json`, with the same keys in both. Use `t('key', { name })` from `useLocale()`, never a literal string in a component. Plurals are objects with `one` / `other` (and `zero` when it reads better). A placeholder can be JSX, such as a `<bdi>` name or a `<Link>`. English buttons and headings use Title Case. Portuguese uses sentence case (“Criar mesa”, “Suas mesas”). Titles are carved capitals in both languages, because Cinzel draws lowercase as small capitals.
- **Never translated:** the wordmark, the theme names, the rule system’s name and its licence attribution.

### Motion (motion.dev)

The app is wrapped in `<MotionConfig reducedMotion="user">`: with the OS setting “reduce motion”, movement snaps into place.

- Route change: the page fades and lifts 6px in, fades out in 120ms (`AnimatePresence mode="wait"` keyed by path).
- Cards on a page arrive one after another (`Stagger`, 60ms apart).
- The d20 winds in with a spring on mount and rolls only while something is loading.
- Frame corners draw themselves in once when the hero panel or dialog appears (`pathLength`: outer bracket 0.9s, inner 0.6s). Skipped under reduced motion.
- Buttons shrink to 98% while pressed.
- Errors, the invite result and the “Copied” label fade and slide 4–8px.
- Theme picker: the selected highlight slides between options (`layoutId`).

Only `transform` and `opacity` animate, plus the one-time stroke draw of the frame corners. The backdrop, glows and gilding are static.

## Do's and Don'ts

- Do use the role tokens (`bg-raised`, `text-fg-muted`, `text-link`). Don't write hex values or Tailwind default colours in components; the defaults are removed. The only fixed colours are the `--brand-*` variables, and only the logo uses them.
- Do keep one primary button per screen.
- Do keep glass to the floating layer: the header bar and one hero card per screen. Don't put glass on glass, on lists or on long text, and don't make inputs glass.
- Do keep ornament to the frame of things: the hero panel and dialog frames, the nameplate, dividers, crests, sigils, rubrics and section diamonds. Don't put ornament inside forms, body text, buttons or navigation, and don't frame solid cards.
- Do keep one relic motif: the d20 (in the arch, the dividers, the brand). Sigil charges are heraldry for tables, not page decoration. Don't add more relics (swords, skulls, dragons) to screens; more than that becomes a fantasy poster.
- Do keep Cinzel to titles (`h1`, `h2`, table names, the nameplate, avatar initials). Don't set body text, labels, buttons or inputs in it.
- Don't use blackletter (UnifrakturCook, Pirata One) in the app layer; carved capitals are the medieval voice here.
- Don't raise the backdrop glow, beam, pool or grain without measuring text on glass again. Don't use `ornament` for anything that needs to look clickable; actions stay `accent`.
- Don't recolour the d20 per theme, and don't use Audiowide for anything but the wordmark.
- Don't bring back the retired Steampunk look, desert orange, or the Punk Grunge stamp and toner blotches.
- Don't add a third style within a layer, and don't start a new layer until it has a row in **Style layers**.
- Do test a new screen in all five themes (four dark, one light) and with reduced transparency and more contrast turned on.
- Do give every interactive element a visible `:focus-visible` outline in `focus`. Don't remove outlines.
- Don't animate layout properties, `box-shadow` or the blur; animate `transform` and `opacity`.
- Don't add autoplaying loops. The die rolls only while work is in progress.
- Do keep text selectable, and keep the brand name in `translate="no"`.
- Do put every new string in both message files. Don't write interface copy as a literal in a component, and don't send the server text it would have to translate without a key in `backend/lang/pt_BR.json`.
- All art is original. Don't use any real brand's logo, characters or artwork, and don't use D&D branding.
