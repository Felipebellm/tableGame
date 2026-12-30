// The table's maps: preparing an image in the browser and measuring the grid laid over it.

import cave from '../assets/maps/cave.webp'
import crypt from '../assets/maps/crypt.webp'
import forestRoad from '../assets/maps/forest-road.webp'
import tavern from '../assets/maps/tavern.webp'

export const mapPath = (tableId) => `/tables/${tableId}/map`

// The server's limits (TableMapController). Shrinking here keeps the work, and the megabytes, off it.
const LONGEST_SIDE = 4096
const MOST_BYTES = 10 * 1024 * 1024
export const FEWEST_SQUARES = 5
export const MOST_SQUARES = 200
/** What a new map starts with when its file name doesn't say. */
export const USUAL_SQUARES = 30

export const isSquareCount = (value) => value !== '' && Number(value) >= FEWEST_SQUARES && Number(value) <= MOST_SQUARES

/** The maps that come with the app, as in ReadyMadeMaps.php. Their names are in the messages, by key. */
export const READY_MADE = [
  { key: 'tavern', preview: tavern, across: 24, down: 18 },
  { key: 'forest-road', preview: forestRoad, across: 30, down: 20 },
  { key: 'cave', preview: cave, across: 30, down: 20 },
  { key: 'crypt', preview: crypt, across: 28, down: 20 },
]

/** How many squares fit on the map, to the nearest whole one. */
export function squares(map) {
  return { across: Math.round(map.squares_across), down: Math.round((map.height / map.width) * map.squares_across) }
}

// Tokens. The same lists as MapToken.php; the colours themselves are in index.css.
export const TOKEN_COLORS = ['red', 'orange', 'amber', 'green', 'teal', 'blue', 'purple', 'gray']
export const TOKEN_SIZES = ['tiny', 'medium', 'large', 'huge', 'gargantuan']

/** The first square of a side counts even when the map's edge cuts it, if its middle is still there. */
const firstSquare = (offset) => (offset > 0.5 ? -1 : 0)

/** The square nearest to `spot` where something `size` squares wide is on the map, as TableMap::within in PHP. */
export function within(map, spot, size) {
  const fit = (at, squares, offset) => {
    const first = firstSquare(offset)
    const last = Math.ceil(squares - offset - 0.5) - 1
    return Math.max(first, Math.min(Math.round(at), last - size + 1))
  }
  return {
    x: fit(spot.x, map.squares_across, map.offset_x),
    y: fit(spot.y, (map.squares_across * map.height) / map.width, map.offset_y),
  }
}

/** A token's column and row as people count them, from 1 at the top left. */
export const squareNumber = (map, { x, y }) => ({ column: x - firstSquare(map.offset_x) + 1, row: y - firstSquare(map.offset_y) + 1 })

/** What fits on a token: "Goblin 12" is G12. */
export function tokenMark(name) {
  const number = /\s(\d{1,2})$/.exec(name)?.[1] ?? ''
  return [...name.trim()][0].toUpperCase() + number
}

/** Why an image can't be used: `unreadable` or `too-big`. */
export class ImageProblem extends Error {
  constructor(reason) {
    super(reason)
    this.reason = reason
  }
}

/**
 * The picture in `file`, ready to send: at most 4096 pixels on a side and 10 MB, whatever format it
 * came in. Drawing it again also leaves behind what a photo's file says about where it was taken.
 */
export async function prepareImage(file) {
  let picture
  try {
    picture = await createImageBitmap(file)
  } catch {
    throw new ImageProblem('unreadable')
  }

  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  const context = canvas.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()

  for (const quality of [0.9, 0.8, 0.65]) {
    let image = await encode(canvas, 'image/webp', quality)
    if (image?.type !== 'image/webp') {
      // Safari can't write WebP. JPEG has no transparency, so what was see-through becomes white.
      context.globalCompositeOperation = 'destination-over'
      context.fillStyle = 'white'
      context.fillRect(0, 0, canvas.width, canvas.height)
      image = await encode(canvas, 'image/jpeg', quality)
    }
    if (image && image.size <= MOST_BYTES) {
      return image
    }
  }
  throw new ImageProblem('too-big')
}

const encode = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality))

/**
 * What a map's file name usually says: "goblin_cave_30x20.jpg" is a Goblin cave, 30 squares across.
 * Pixel sizes such as 1920x1080 have more digits and don't count.
 */
export function readFileName(fileName) {
  const bare = fileName.replace(/\.[a-z0-9]+$/i, '')
  const size = /(?<!\d)(\d{1,3})\s*[x×]\s*(\d{1,3})(?!\d)/i.exec(bare)
  const name = bare
    .replace(size?.[0] ?? '', ' ')
    .replace(/[_\-.[\](){}\s]+/g, ' ')
    .trim()
    .slice(0, 80)
  return {
    name: name.charAt(0).toUpperCase() + name.slice(1),
    squares: size && isSquareCount(size[1]) ? Number(size[1]) : null,
  }
}
