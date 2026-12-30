// Draws the ready-made maps: tavern, forest-road, cave and crypt. All of it is made here, from shapes
// and noise with fixed seeds, so the maps belong to this project and come out the same every time.
//
//   docker run --rm --network none -v "$PWD:/app" -v <a folder with playwright-core>:/tools:ro \
//     -e PLAYWRIGHT=/tools/node_modules/playwright-core \
//     mcr.microsoft.com/playwright:v1.66.1-noble node /app/scripts/maps/draw.cjs [name…]
//
// It writes the maps to backend/resources/maps and their previews to frontend/src/assets/maps. One
// square is 100 pixels; when a map's size changes, change it in ReadyMadeMaps.php and maps.js too.
const fs = require('fs')
const path = require('path')
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core')

const names = process.argv.length > 2 ? process.argv.slice(2) : ['tavern', 'forest-road', 'cave', 'crypt']
const root = path.join(__dirname, '../..')
const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8')

async function draw(browser, name) {
  const page = await browser.newPage()
  page.setDefaultTimeout(0)
  await page.setContent('<!doctype html>')
  await page.addScriptTag({ content: read('kit.js') + read(`${name}.js`) })
  const made = await page.evaluate(() => {
    const map = draw()
    const preview = document.createElement('canvas')
    preview.width = 480
    preview.height = Math.round((480 * map.height) / map.width)
    const c = preview.getContext('2d')
    c.imageSmoothingQuality = 'high'
    c.drawImage(map, 0, 0, preview.width, preview.height)
    return { size: `${map.width}x${map.height}`, map: map.toDataURL('image/webp', 0.9), preview: preview.toDataURL('image/webp', 0.8) }
  })
  for (const [folder, image] of [['backend/resources/maps', made.map], ['frontend/src/assets/maps', made.preview]]) {
    const bytes = Buffer.from(image.split(',')[1], 'base64')
    fs.writeFileSync(path.join(root, folder, `${name}.webp`), bytes)
    console.log(`${folder}/${name}.webp`, made.size, `${Math.round(bytes.length / 1024)} KB`)
  }
  await page.close()
}

chromium.launch().then(async (browser) => {
  await Promise.all(names.map((name) => draw(browser, name)))
  await browser.close()
})
