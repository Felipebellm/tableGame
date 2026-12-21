// The five colour themes. Their colours live in src/index.css under [data-theme='<id>'];
// this list only names them. Keep the ids in step with the boot script in index.html.
// Each one is built on the Design Reference palette named in its comment.
export const THEMES = [
  {
    id: 'smoked-quartz',
    name: 'Smoked Quartz',
    // Palette 52 Smoked Quartz
    mood: 'Ice blue on smoked glass',
    scheme: 'dark',
  },
  {
    id: 'outrun',
    name: 'Outrun',
    // Palette 29 Outrun Dusk
    mood: 'Hot pink on violet night',
    scheme: 'dark',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    // Palette 34 Polar Night
    mood: 'Mint on deep navy',
    scheme: 'dark',
  },
  {
    id: 'acid',
    name: 'Acid',
    // Palette 16 Acid Flyer
    mood: 'Acid lime on soot, highest contrast',
    scheme: 'dark',
  },
  {
    id: 'frost',
    name: 'Frost',
    // Palette 49 Pearl Frost
    mood: 'Violet on pearl, the light theme',
    scheme: 'light',
  },
]

export const DEFAULT_THEME = 'smoked-quartz'
export const THEME_STORAGE_KEY = 'tablegame.theme'

export function isThemeId(value) {
  return THEMES.some((theme) => theme.id === value)
}
