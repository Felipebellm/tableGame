// The table's maps: preparing an image in the browser and measuring the grid laid over it.

export const mapPath = (tableId) => `/tables/${tableId}/map`

// The server's limits (TableMapController). Shrinking here keeps the work, and the megabytes, off it.
const LONGEST_SIDE = 4096
const MOST_BYTES = 10 * 1024 * 1024
export const FEWEST_SQUARES = 5
export const MOST_SQUARES = 200
/** What a new map starts with when its file name doesn't say. */
export const USUAL_SQUARES = 30

export const isSquareCount = (value) => value !== '' && Number(value) >= FEWEST_SQUARES && Number(value) <= MOST_SQUARES

/** How many squares fit on the map, to the nearest whole one. */
export function squares(map) {
  return { across: Math.round(map.squares_across), down: Math.round((map.height / map.width) * map.squares_across) }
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
