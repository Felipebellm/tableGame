// The five colour themes. Their colours live in src/index.css under [data-theme='<id>'];
// this list only names them. Keep the ids in step with the boot script in index.html.
// Each one is built on the Design Reference palette named in its comment.
export const THEMES = [
  {
    id: 'midnight',
    name: 'Midnight',
    // Palette 34 Polar Night
    mood: 'Mint on deep navy',
    scheme: 'dark',
  },
  {
    id: 'stained-glass',
    name: 'Stained Glass',
    // Palette 17 Stained Glass
    mood: 'Gold on violet',
    scheme: 'dark',
  },
  {
    id: 'charcoal',
    name: 'Charcoal',
    // Palette 16 Acid Flyer
    mood: 'Acid lime on black, highest contrast',
    scheme: 'dark',
  },
  {
    id: 'vellum',
    name: 'Vellum',
    // Palette 18 Illuminated Vellum
    mood: 'Blue ink on cream',
    scheme: 'light',
  },
  {
    id: 'ivory',
    name: 'Ivory',
    // Palette 46 Maison
    mood: 'Forest green on ivory paper',
    scheme: 'light',
  },
]

export const DEFAULT_THEME = 'midnight'
export const THEME_STORAGE_KEY = 'tablegame.theme'

export function isThemeId(value) {
  return THEMES.some((theme) => theme.id === value)
}
