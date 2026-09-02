# Design System

> **Scope note:** This design system currently applies **only** to the
> **login screen** and the **home/dashboard shell**. Every other part of
> the app is unstyled placeholder. This is a **temporary theme**,
> inspired by GitHub's Primer design system, and will be **replaced with
> the app's real visual identity** in a future iteration. Tokens live in
> [`frontend/tailwind.config.js`](frontend/tailwind.config.js) — update
> the config, not individual components, when that happens.

## Color

| Token | Value | Tailwind class | Usage |
|---|---|---|---|
| `canvas` | `#ffffff` | `bg-canvas` | Page/card background |
| `canvas-subtle` | `#f6f8fa` | `bg-canvas-subtle` | Secondary surface (page behind cards, hover surfaces) |
| `border` | `#d0d7de` | `border-border` | All 1px borders (cards, inputs, buttons, header) |
| `fg` | `#1f2328` | `text-fg` | Primary text |
| `fg-muted` | `#59636e` | `text-fg-muted` | Secondary text (help text, descriptions) |
| `accent` | `#0969da` | `bg-accent` / `text-accent` | Primary button fill, links, avatar fill, focus ring color |
| `accent-hover` | `#0550ae` | `hover:bg-accent-hover` | Primary button hover state |
| `success` | `#1a7f37` | `text-success` / `bg-success` | Reserved for future success states |
| `danger` | `#d1242f` | `text-danger` / `bg-danger` | Validation errors, error banners |

## Typography

- **Font family:** `-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif`
  (`font-sans`, applied to `body`)
- **Scale used so far:**
  - `text-2xl` (24px) — screen titles ("Table Game" on login, page headers)
  - `text-xl` (20px) — card headings ("Welcome, {name}")
  - `text-sm` (14px) — labels, nav user name, buttons, helper/error text
  - Base (16px) — body copy

No custom font-size scale was needed yet; Tailwind's defaults are used
alongside the custom font family.

## Spacing

Base unit: **8px**, exposed as numbered steps matching multiples of 8:

| Token | Value | Tailwind class |
|---|---|---|
| `1` | `8px` | `p-1`, `gap-1`, `m-1`, ... |
| `2` | `16px` | `p-2`, `gap-2`, ... |
| `3` | `24px` | `p-3`, `px-3`, ... |
| `4` | `32px` | `p-4`, `py-4`, ... |
| `5` | `40px` | — |
| `6` | `48px` | — |

These override Tailwind's numeric spacing scale for the keys `1`–`6`
(Tailwind's other spacing values, e.g. fractional/arbitrary, remain
available for one-off cases).

## Radius

- **Default radius:** `6px`, applied as the `DEFAULT` `borderRadius` token
  (`rounded` class). Used on cards, inputs, and buttons — nothing in this
  theme uses a different radius.

## Shadows

- **Card shadow:** Tailwind's default `shadow-sm`, applied to the login
  card and content cards. Subtle, not part of the custom token set.
- **Button hover shadow:** custom `shadow-btn-hover` token
  (`0 1px 0 rgba(31, 35, 40, 0.04)`), applied only on `:hover` for
  buttons — buttons are flat by default and gain a hairline shadow on
  hover, matching Primer's button behavior.

## Components

### Buttons

- **Primary** (e.g. "Sign in"): `bg-accent` fill, white text, `border
  border-accent`, `rounded`, `hover:bg-accent-hover`,
  `hover:shadow-btn-hover`. Disabled state: `opacity-60
  cursor-not-allowed`.
- **Secondary** (e.g. "Log out"): `bg-canvas` fill, `border-border`,
  `text-fg`, `rounded`, `hover:bg-canvas-subtle`,
  `hover:shadow-btn-hover`.

### Inputs

- `border border-border`, `rounded`, `px-2 py-1`.
- Focus state: `focus:border-accent focus:ring-3 focus:ring-accent`,
  where the `accent` ring color is defined at ~30% opacity
  (`rgba(9, 105, 218, 0.3)`) via the `ringColor.accent` token — this is
  the "blue focus ring at ~30% opacity" from the source spec.
- Error state: field gets `aria-invalid`, with a `text-danger` message
  rendered below it (no red border override yet — validation is
  communicated via message + color, not a red input border).

### Cards

- `bg-canvas`, `border border-border`, `rounded`, `shadow-sm`, internal
  padding using the spacing scale (`p-3`/`p-4`).

### Top nav (home shell)

- `bg-canvas`, `border-b border-border`, horizontal padding `px-3`,
  vertical `py-2`. Avatar is a filled `bg-accent` circle with the user's
  first initial, white text.

## Implementation

All tokens are defined once in
[`frontend/tailwind.config.js`](frontend/tailwind.config.js) under
`theme.extend`, and consumed via Tailwind utility classes in
[`frontend/src/pages/Login.jsx`](frontend/src/pages/Login.jsx) and
[`frontend/src/pages/Home.jsx`](frontend/src/pages/Home.jsx). No hex
values are hardcoded in component files.
