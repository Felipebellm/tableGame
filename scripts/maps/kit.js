// Drawing kit for the ready-made maps. Everything is measured in grid squares; light comes from the top left.
const S = 100
const INK = '#1b130d'
const TAU = Math.PI * 2

function random(seed) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  next.in = (from, to) => from + next() * (to - from)
  next.of = (list) => list[Math.floor(next() * list.length)]
  return next
}

// ---- Noise ----
function hash(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function noise(x, y, seed = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y)
  let fx = x - x0, fy = y - y0
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const a = hash(x0, y0, seed), b = hash(x0 + 1, y0, seed), c = hash(x0, y0 + 1, seed), d = hash(x0 + 1, y0 + 1, seed)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
/** About -1 to 1. */
function fbm(x, y, seed = 0, octaves = 4) {
  let sum = 0, size = 0.5, total = 0
  for (let i = 0; i < octaves; i++) {
    sum += (noise(x, y, seed + i * 17) * 2 - 1) * size
    total += size
    size /= 2
    x = x * 2.03 + 11.3
    y = y * 2.03 + 7.7
  }
  return sum / total
}
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')
const shade = (color, by) => hex(rgb(color).map((v) => v * by))
const blend = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => mix(v, B[i], t))) }

/** Nearest cell points: [distance to nearest, distance to second, id]. */
const cell = [0, 0, 0]
function worley(x, y, seed, jitter = 0.8) {
  const cx = Math.floor(x), cy = Math.floor(y)
  let first = 9, second = 9, id = 0
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const X = cx + i, Y = cy + j
    const dx = X + 0.5 + (hash(X, Y, seed) - 0.5) * jitter - x, dy = Y + 0.5 + (hash(X, Y, seed + 5) - 0.5) * jitter - y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d < first) { second = first; first = d; id = hash(X, Y, seed + 9) } else if (d < second) second = d
  }
  cell[0] = first; cell[1] = second; cell[2] = id
  return cell
}

// ---- Distances, in squares. Below zero is inside. ----
function toLine(points, x, y) {
  let best = 1e9
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i]
    const vx = bx - ax, vy = by - ay
    const t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1))
    const dx = x - ax - vx * t, dy = y - ay - vy * t
    const d = dx * dx + dy * dy
    if (d < best) best = d
  }
  return Math.sqrt(best)
}
function toBox([x0, y0, x1, y1], x, y) {
  const dx = Math.max(x0 - x, x - x1), dy = Math.max(y0 - y, y - y1)
  return dx > 0 && dy > 0 ? Math.sqrt(dx * dx + dy * dy) : Math.max(dx, dy)
}
const soft = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4 }
/** A smooth line through points. */
function curve(points, steps = 10) {
  const out = []
  for (let i = 0; i < points.length - 1; i++) {
    const p = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      out.push([0, 1].map((k) => 0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t * t * t)))
    }
  }
  out.push(points.at(-1))
  return out
}

// ---- A sheet to draw on ----
function sheet(across, down) {
  const canvas = document.createElement('canvas')
  canvas.width = across * S
  canvas.height = down * S
  const c = canvas.getContext('2d')
  c.scale(S, S)
  c.lineJoin = c.lineCap = 'round'
  return Object.assign(c, { across, down })
}
/** Paint every pixel: `paint(x, y, out)` fills out with r, g, b (and alpha). */
function pixels(c, paint) {
  const W = c.canvas.width, H = c.canvas.height
  const image = c.createImageData(W, H)
  const data = image.data
  const out = [0, 0, 0, 255]
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
    out[3] = 255
    paint((i + 0.5) / S, (j + 0.5) / S, out)
    data[k] = out[0]; data[k + 1] = out[1]; data[k + 2] = out[2]; data[k + 3] = out[3]
  }
  c.putImageData(image, 0, 0)
}
const set = (out, color, by = 1) => { out[0] = color[0] * by; out[1] = color[1] * by; out[2] = color[2] * by }
const toward = (out, color, t) => { out[0] = mix(out[0], color[0], t); out[1] = mix(out[1], color[1], t); out[2] = mix(out[2], color[2], t) }

// ---- Floors, as functions for `pixels` ----
const WOOD = [rgb('#8a5a34'), rgb('#7b4d2b'), rgb('#966540'), rgb('#6f4526')]
function planks(x, y, out, { wide = 0.5, seed = 1, by = 1, colors = WOOD } = {}) {
  const row = Math.floor(y / wide)
  const long = 3.5
  const along = x + hash(row, 1, seed) * long
  const board = Math.floor(along / long)
  const id = hash(row, board, seed + 3)
  const grain = fbm(x * 0.9 + id * 40, y * 11 + id * 9, seed, 4)
  const ring = Math.sin((y * 26 + fbm(x * 0.7 + id * 30, y * 2.5, seed + 4, 3) * 9)) * 0.5
  let tone = 0.95 + (id - 0.5) * 0.22 + grain * 0.2 + ring * 0.045
  const edgeY = Math.min(y - row * wide, (row + 1) * wide - y), edgeX = Math.min(along - board * long, (board + 1) * long - along)
  tone *= 0.45 + 0.55 * smooth(0.004, 0.03, Math.min(edgeY, edgeX))
  set(out, colors[Math.floor(id * colors.length)], tone * by)
  if (edgeX < 0.13 && edgeX > 0.07 && Math.abs(edgeY - 0.11) < 0.028) toward(out, [25, 18, 14], 0.75)
}
function cobbles(x, y, out, { size = 0.36, seed = 1, color = rgb('#7d776d'), gap = rgb('#3b352e'), by = 1 } = {}) {
  const [near, next, id] = worley(x / size, y / size, seed, 0.62)
  const edge = next - near
  const n = fbm(x * 5, y * 5, seed, 3)
  set(out, gap, 0.9 + n * 0.2)
  const t = smooth(0.06, 0.2, edge)
  const tone = (0.78 + id * 0.36 + n * 0.15 + (0.45 - near) * 0.25) * by
  toward(out, [color[0] * tone, color[1] * tone, color[2] * tone * (0.94 + id * 0.1)], t)
}
/** Slabs that fill whole squares, some of them split. */
function slabs(x, y, out, { seed = 1, color = rgb('#857f76'), gap = rgb('#2a2622'), by = 1, wear = 1 } = {}) {
  const wx = x + fbm(x * 2.2, y * 2.2, seed + 40, 2) * 0.03, wy = y + fbm(x * 2.2, y * 2.2, seed + 50, 2) * 0.03
  const cx = Math.floor(wx), cy = Math.floor(wy)
  let u = wx - cx, v = wy - cy, id = hash(cx, cy, seed)
  let edge = Math.min(u, 1 - u, v, 1 - v)
  const kind = hash(cx, cy, seed + 7)
  if (kind < 0.24) { const at = 0.5; edge = Math.min(edge, Math.abs(v - at)); id = hash(cx * 2, cy * 2 + (v > at), seed + 8) }
  else if (kind < 0.46) { const at = 0.5; edge = Math.min(edge, Math.abs(u - at)); id = hash(cx * 2 + (u > at), cy * 2, seed + 8) }
  else if (kind < 0.54) { edge = Math.min(edge, Math.abs(u - 0.5), Math.abs(v - 0.5)); id = hash(cx * 2 + (u > 0.5), cy * 2 + (v > 0.5), seed + 8) }
  const n = fbm(x * 3.1, y * 3.1, seed + 1, 5), fine = fbm(x * 13, y * 13, seed + 2, 2)
  let tone = 0.86 + (id - 0.5) * 0.26 + n * 0.22 * wear + fine * 0.07
  // A lit top left edge and a dark bottom right one.
  tone += 0.09 * (1 - smooth(0.03, 0.09, Math.min(u, v))) - 0.09 * (1 - smooth(0.03, 0.1, Math.min(1 - u, 1 - v)))
  const crack = Math.abs(fbm(x * 1.4, y * 1.4, seed + 21, 4))
  if (hash(cx, cy, seed + 11) < 0.22 * wear) tone *= 0.62 + 0.38 * smooth(0, 0.035, crack)
  set(out, gap)
  toward(out, [color[0] * tone * by, color[1] * tone * by, color[2] * tone * by], smooth(0.012, 0.045, edge))
}

// ---- Shapes ----
const at = (c, x, y, turn, draw) => { c.save(); c.translate(x, y); c.rotate(turn); draw(); c.restore() }
function blob(x, y, r, { rough = 0.18, points = 12, r: rnd = Math.random, stretch = 1, turn = 0 } = {}) {
  const spots = []
  for (let i = 0; i < points; i++) {
    const a = (i / points) * TAU, d = r * (1 + (rnd() - 0.5) * 2 * rough)
    const px = Math.cos(a) * d * stretch, py = Math.sin(a) * d
    spots.push([x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)])
  }
  return closed(spots)
}
function closed(spots) {
  const path = new Path2D(), n = spots.length
  const mid = (i) => [(spots[i % n][0] + spots[(i + 1) % n][0]) / 2, (spots[i % n][1] + spots[(i + 1) % n][1]) / 2]
  path.moveTo(...mid(0))
  for (let i = 1; i <= n; i++) path.quadraticCurveTo(...spots[i % n], ...mid(i))
  path.closePath()
  return path
}
function poly(spots) {
  const path = new Path2D()
  spots.forEach((p, i) => (i ? path.lineTo(...p) : path.moveTo(...p)))
  path.closePath()
  return path
}
function box(x, y, w, h, r = 0.05) { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p }
function disc(x, y, r) { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p }

/** One solid thing: its shadow, its colour and its ink line. */
function thing(c, path, fill, { drop = 0.12, line = 0.035, ink = INK, dark = 0.55 } = {}) {
  c.save()
  if (drop) {
    c.shadowColor = `rgba(8,5,3,${dark})`
    c.shadowBlur = drop * S * 0.9
    c.shadowOffsetX = drop * S * 0.75
    c.shadowOffsetY = drop * S
  }
  c.fillStyle = fill
  c.fill(path)
  c.restore()
  if (line) { c.strokeStyle = ink; c.lineWidth = line; c.stroke(path) }
}
/** Wood grain over a path that was just filled; `along` is the angle of the grain. */
function grain(c, path, [x, y, w, h], rnd, { across = false, boards = 0, dark = 0.3 } = {}) {
  c.save()
  c.clip(path)
  const long = across ? h : w, wide = across ? w : h
  const line = (o, from, to, wave) => {
    c.beginPath()
    for (let i = 0; i <= 8; i++) {
      const l = mix(from, to, i / 8), off = o + Math.sin(i * 1.3 + wave) * 0.012
      const p = across ? [x + off, y + l] : [x + l, y + off]
      if (i) c.lineTo(...p); else c.moveTo(...p)
    }
    c.stroke()
  }
  for (let i = 0; i < wide * 26; i++) {
    c.strokeStyle = rnd() < 0.7 ? `rgba(30,14,4,${rnd.in(0.08, dark)})` : `rgba(255,214,160,${rnd.in(0.05, 0.16)})`
    c.lineWidth = rnd.in(0.006, 0.02)
    const from = rnd.in(-0.2, 0.6) * long
    line(rnd() * wide, from, from + rnd.in(0.3, 1) * long, rnd() * 9)
  }
  for (let i = 1; i < boards; i++) { c.strokeStyle = 'rgba(20,10,4,.75)'; c.lineWidth = 0.022; line((i * wide) / boards, 0, long, 0) }
  c.restore()
}
function glow(c, x, y, r, color, strength = 0.5, how = 'screen') {
  c.save()
  c.globalCompositeOperation = how
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  const [R, G, B] = rgb(color)
  g.addColorStop(0, `rgba(${R},${G},${B},${strength})`)
  g.addColorStop(0.35, `rgba(${R},${G},${B},${strength * 0.45})`)
  g.addColorStop(1, `rgba(${R},${G},${B},0)`)
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
}
/** Night or indoor dark, with holes where the lights are: [x, y, radius, how much of the dark goes]. */
function dark(c, color, amount, lights) {
  const d = sheet(c.across, c.down)
  d.globalAlpha = amount
  d.fillStyle = color
  d.fillRect(0, 0, c.across, c.down)
  d.globalAlpha = 1
  d.globalCompositeOperation = 'destination-out'
  for (const [x, y, r, away = 1] of lights) {
    const g = d.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(0,0,0,${away})`)
    g.addColorStop(0.45, `rgba(0,0,0,${away * 0.7})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    d.fillStyle = g
    d.fillRect(x - r, y - r, r * 2, r * 2)
  }
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalCompositeOperation = 'multiply'
  c.drawImage(d.canvas, 0, 0)
  c.restore()
}
/** The last coat: a little grain on everything, and darker corners. */
function finish(c, { seed = 3, corners = 0.35 } = {}) {
  const image = c.getImageData(0, 0, c.canvas.width, c.canvas.height), d = image.data, W = c.canvas.width, H = c.canvas.height
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
    const n = 1 + (noise(i / 2.5, j / 2.5, seed) - 0.5) * 0.09 + (noise(i / 60, j / 60, seed + 1) - 0.5) * 0.09
    const u = (i / W) * 2 - 1, v = (j / H) * 2 - 1
    const edge = 1 - corners * smooth(0.7, 1.9, u * u + v * v)
    d[k] *= n * edge; d[k + 1] *= n * edge; d[k + 2] *= n * edge
  }
  c.putImageData(image, 0, 0)
}

// ---- Things that stand on more than one map ----
function rock(c, x, y, r, rnd, color = '#7f7b74') {
  const n = 9, turn = rnd() * TAU, spots = []
  for (let i = 0; i < n; i++) { const a = turn + (i / n) * TAU, d = r * rnd.in(0.78, 1.12); spots.push([x + Math.cos(a) * d * 1.12, y + Math.sin(a) * d * 0.92]) }
  thing(c, poly(spots), shade(color, 0.72), { drop: Math.min(0.16, r * 0.3) })
  const top = spots.map(([px, py]) => [mix(px, x, 0.36) - r * 0.12, mix(py, y, 0.36) - r * 0.15])
  c.save()
  c.clip(poly(spots))
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n, a = Math.atan2((spots[i][1] + spots[k][1]) / 2 - y, (spots[i][0] + spots[k][0]) / 2 - x)
    c.fillStyle = shade(color, 0.82 - 0.3 * Math.cos(a - Math.PI * 0.25) + rnd.in(-0.04, 0.04))
    c.fill(poly([spots[i], spots[k], top[k], top[i]]))
  }
  c.fillStyle = shade(color, 1.14)
  c.fill(poly(top))
  c.strokeStyle = 'rgba(20,16,12,.35)'
  c.lineWidth = 0.014
  c.stroke(poly(top))
  for (let i = 0; i < 26 * r; i++) { c.fillStyle = rnd() < 0.6 ? 'rgba(20,18,14,.28)' : 'rgba(255,250,235,.2)'; c.fill(disc(x + rnd.in(-r, r), y + rnd.in(-r, r), rnd.in(0.008, 0.026))) }
  c.restore()
  c.strokeStyle = INK
  c.lineWidth = 0.035
  c.stroke(poly(spots))
}
function barrel(c, x, y, rnd, r = 0.36) {
  thing(c, disc(x, y, r), '#7a4a26')
  grain(c, disc(x, y, r * 0.84), [x - r, y - r, r * 2, r * 2], rnd, { boards: 5 })
  c.strokeStyle = '#4c4a4a'; c.lineWidth = r * 0.17; c.stroke(disc(x, y, r * 0.9))
  c.strokeStyle = 'rgba(210,205,200,.45)'; c.lineWidth = 0.018; c.beginPath(); c.arc(x, y, r * 0.92, Math.PI * 0.9, Math.PI * 1.6); c.stroke()
  c.strokeStyle = INK; c.lineWidth = 0.03; c.stroke(disc(x, y, r))
}
function crate(c, x, y, rnd, size = 0.8, turn = 0) {
  at(c, x, y, turn, () => {
    const h = size / 2, p = box(-h, -h, size, size, 0.03)
    thing(c, p, '#94683c')
    grain(c, p, [-h, -h, size, size], rnd, { boards: 4 })
    const w = size * 0.15
    for (const [bx, by, bw, bh] of [[-h, -h, size, w], [-h, h - w, size, w], [-h, -h, w, size], [h - w, -h, w, size]]) thing(c, box(bx, by, bw, bh, 0.01), '#a97c4b', { drop: 0.02, line: 0.018 })
    c.strokeStyle = INK; c.lineWidth = 0.03; c.stroke(p)
  })
}
function sack(c, x, y, rnd, r = 0.3) {
  thing(c, blob(x, y, r, { r: rnd, rough: 0.1, points: 9 }), '#b39a6b')
  c.strokeStyle = 'rgba(60,42,20,.6)'; c.lineWidth = 0.02
  for (let i = 0; i < 6; i++) { const a = rnd() * TAU; c.beginPath(); c.moveTo(x + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05); c.lineTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7); c.stroke() }
  thing(c, disc(x, y, r * 0.2), '#8a6f42', { drop: 0.02, line: 0.02 })
}
function chest(c, x, y, rnd, turn = 0) {
  at(c, x, y, turn, () => {
    const p = box(-0.42, -0.28, 0.84, 0.56, 0.05)
    thing(c, p, '#7d4b22')
    grain(c, p, [-0.42, -0.28, 0.84, 0.56], rnd, { boards: 3 })
    for (const bx of [-0.36, 0.24]) thing(c, box(bx, -0.28, 0.12, 0.56, 0.01), '#b08a3e', { drop: 0, line: 0.018 })
    c.strokeStyle = INK; c.lineWidth = 0.035; c.stroke(p)
    thing(c, box(-0.08, 0.17, 0.16, 0.16, 0.03), '#d8b45a', { drop: 0.03, line: 0.02 })
  })
}
function fire(c, x, y, r, rnd) {
  for (const [size, color] of [[1, '#c2410c'], [0.74, '#f07a1a'], [0.5, '#fbbf3c'], [0.26, '#fff1b8']]) {
    const spots = []
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, d = r * size * (i % 2 ? rnd.in(0.55, 0.7) : rnd.in(0.85, 1.15)); spots.push([x + Math.cos(a) * d, y + Math.sin(a) * d]) }
    c.fillStyle = color
    c.fill(closed(spots))
  }
}
function campfire(c, x, y, rnd) {
  c.fillStyle = 'rgba(20,14,10,.65)'; c.fill(blob(x, y, 0.72, { r: rnd, rough: 0.12 }))
  for (let i = 0; i < 4; i++) at(c, x, y, i * 0.8 + 0.3, () => { const p = box(-0.46, -0.075, 0.92, 0.15, 0.06); thing(c, p, '#4a2f1b', { drop: 0.03, line: 0.025 }) })
  fire(c, x, y, 0.4, rnd)
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; rock(c, x + Math.cos(a) * 0.6, y + Math.sin(a) * 0.6, rnd.in(0.13, 0.17), rnd) }
}
function bones(c, x, y, rnd) {
  for (let i = 0; i < 6; i++) at(c, x + rnd.in(-0.42, 0.42), y + rnd.in(-0.36, 0.36), rnd() * TAU, () => {
    const l = rnd.in(0.12, 0.22)
    for (const [w, color] of [[0.095, INK], [0.055, '#d9cfb4']]) {
      c.strokeStyle = c.fillStyle = color; c.lineWidth = w
      c.beginPath(); c.moveTo(-l, 0); c.lineTo(l, 0); c.stroke()
      for (const e of [-l, l]) for (const o of [-0.035, 0.035]) c.fill(disc(e, o, w * 0.62))
    }
  })
  at(c, x + 0.05, y, rnd() * TAU, () => {
    thing(c, blob(0, 0, 0.16, { r: rnd, rough: 0.05, stretch: 1.15 }), '#e6dcc2', { drop: 0.05, line: 0.028 })
    c.fillStyle = INK; c.fill(disc(-0.06, 0.05, 0.036)); c.fill(disc(0.06, 0.05, 0.036))
  })
}
function rubble(c, x, y, spread, count, rnd, color) {
  for (let i = 0; i < count; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * spread; rock(c, x + Math.cos(a) * d, y + Math.sin(a) * d, rnd.in(0.06, 0.3) * (1.15 - d / spread / 2), rnd, color) }
}
