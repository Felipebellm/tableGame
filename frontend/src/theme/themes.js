// The five colour themes. Their colours live in src/index.css under [data-theme='<id>'];
// this list only names them. Keep the ids in step with the boot script in index.html.
export const THEMES = [
  {
    id: 'desert-forge',
    name: 'Desert Forge',
    mood: 'Burnt orange on scorched leather and brass',
    scheme: 'dark',
  },
  {
    id: 'brass-clockwork',
    name: 'Brass Clockwork',
    mood: 'Verdigris on polished brass and workshop paper',
    scheme: 'light',
  },
  {
    id: 'rust-riot',
    name: 'Rust Riot',
    mood: 'Acid lime on soot and oxidised rust',
    scheme: 'dark',
  },
  {
    id: 'parchment-map',
    name: 'Parchment Map',
    mood: 'Terracotta ink on an old campaign map',
    scheme: 'light',
  },
  {
    id: 'desert-night',
    name: 'Desert Night',
    mood: 'Teal lantern light over indigo dunes',
    scheme: 'dark',
  },
]

export const DEFAULT_THEME = 'desert-forge'
export const THEME_STORAGE_KEY = 'tablegame.theme'

export function isThemeId(value) {
  return THEMES.some((theme) => theme.id === value)
}
