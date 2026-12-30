// The inside of a tavern: 24 x 18 squares. Hall with a bar, kitchen, storeroom, back room, and the street in front.
function draw() {
  const c = sheet(24, 18), rnd = random(11)
  const inside = [1, 1, 23, 16]
  const rooms = { hall: [1, 1, 16, 16], kitchen: [16, 1, 23, 7], store: [16, 7, 23, 11], back: [16, 11, 23, 16] }
  const grass = rgb('#56683a')
  pixels(c, (x, y, out) => {
    if (toBox(inside, x, y) < 0) {
      if (toBox(rooms.kitchen, x, y) < 0) slabs(x, y, out, { seed: 4, color: rgb('#8d8171') })
      else if (toBox(rooms.store, x, y) < 0) slabs(x, y, out, { seed: 9, color: rgb('#746c62'), wear: 1.5 })
      else if (toBox(rooms.back, x, y) < 0) planks(y, x, out, { seed: 6, by: 0.86, colors: [rgb('#7b4a31'), rgb('#6d3f29'), rgb('#84533a')] })
      else planks(x, y, out, { seed: 2 })
      return
    }
    const n = fbm(x * 1.3, y * 1.3, 5, 4)
    if (y > 15.5 + n * 0.12) { cobbles(x, y, out, { seed: 8, color: rgb('#77736b') }); toward(out, grass, 0.7 * smooth(0.42, 0.62, fbm(x * 0.9 + 9, y * 0.9, 31, 4) + 0.12)) }
    else { const t = 0.82 + n * 0.3 + fbm(x * 9, y * 9, 6, 2) * 0.22; set(out, grass, t) }
  })
  for (let i = 0; i < 5000; i++) {
    const x = rnd() * 24, y = rnd() * 15.6
    if (toBox([0.9, 0.9, 23.1, 16], x, y) < 0) continue
    c.strokeStyle = rnd() < 0.5 ? 'rgba(135,155,80,.5)' : 'rgba(30,42,18,.45)'; c.lineWidth = 0.018
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + rnd.in(-0.06, 0.06), y - rnd.in(0.06, 0.16)); c.stroke()
  }

  // Dark along the walls, so the rooms have depth.
  for (const [x0, y0, x1, y1] of Object.values(rooms)) {
    c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip()
    c.shadowColor = 'rgba(10,5,2,.85)'; c.shadowBlur = 75; c.lineWidth = 0.3; c.strokeStyle = 'rgba(10,5,2,.5)'
    c.shadowOffsetX = 14; c.shadowOffsetY = 18
    c.strokeRect(x0, y0, x1 - x0, y1 - y0); c.restore()
  }

  rug(3.05, 6.1, 2.9, 3.8, '#7c2323', '#c79a45')
  rug(17.6, 12.6, 3.8, 2.3, '#27405e', '#b98f4a')
  c.fillStyle = 'rgba(40,14,8,.35)'
  for (const [x, y, r] of [[10.6, 11.1, 0.35], [5.2, 13.4, 0.28], [18.2, 4.1, 0.3]]) c.fill(blob(x, y, r, { r: rnd, rough: 0.3 }))

  function rug(x, y, w, h, color, trim) {
    const p = box(x, y, w, h, 0.05)
    thing(c, p, color, { drop: 0.03, line: 0.03 })
    c.save(); c.clip(p)
    c.strokeStyle = trim; c.lineWidth = 0.07; c.strokeRect(x + 0.2, y + 0.2, w - 0.4, h - 0.4)
    c.lineWidth = 0.025; c.strokeRect(x + 0.34, y + 0.34, w - 0.68, h - 0.68)
    const cx = x + w / 2, cy = y + h / 2
    for (const k of [1, 0.66, 0.33]) { c.fillStyle = k === 0.66 ? color : k === 1 ? shade(trim, 0.85) : trim; c.fill(poly([[cx, cy - h * 0.3 * k], [cx + w * 0.3 * k, cy], [cx, cy + h * 0.3 * k], [cx - w * 0.3 * k, cy]])) }
    for (let i = 0; i < 260 * w; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.11)' : 'rgba(255,230,190,.07)'; c.fillRect(x + rnd() * w, y + rnd() * h, 0.09, 0.016) }
    c.restore()
    const flat = w > h
    c.strokeStyle = shade(trim, 0.9); c.lineWidth = 0.02
    for (let i = 0.08; i < (flat ? h : w); i += 0.11) for (const s of [0, 1]) { c.beginPath(); if (flat) { c.moveTo(x + s * w, y + i); c.lineTo(x + s * w + (s ? 0.12 : -0.12), y + i) } else { c.moveTo(x + i, y + s * h); c.lineTo(x + i, y + s * h + (s ? 0.12 : -0.12)) } c.stroke() }
  }
  function stool(x, y) {
    thing(c, disc(x, y, 0.27), '#8f6136'); grain(c, disc(x, y, 0.27), [x - 0.27, y - 0.27, 0.54, 0.54], rnd)
    c.strokeStyle = 'rgba(255,220,170,.25)'; c.lineWidth = 0.025; c.beginPath(); c.arc(x, y, 0.21, Math.PI, Math.PI * 1.6); c.stroke()
  }
  function mug(x, y) {
    c.strokeStyle = INK; c.lineWidth = 0.055; c.beginPath(); c.arc(x + 0.1, y, 0.055, 0, TAU); c.stroke()
    thing(c, disc(x, y, 0.09), '#6b6a68', { drop: 0.04, line: 0.02 }); c.fillStyle = '#e8c877'; c.fill(disc(x, y, 0.06)); c.fillStyle = '#fff4d2'; c.fill(disc(x - 0.015, y - 0.015, 0.032))
  }
  function plate(x, y) {
    thing(c, disc(x, y, 0.15), '#cfc6b4', { drop: 0.04, line: 0.02 }); c.strokeStyle = 'rgba(90,80,60,.6)'; c.lineWidth = 0.014; c.stroke(disc(x, y, 0.1))
    c.fillStyle = rnd.of(['#8a4b22', '#b5762f', '#6f7f35']); c.fill(blob(x, y, 0.07, { r: rnd }))
  }
  function candle(x, y) { thing(c, disc(x, y, 0.1), '#8c7440', { drop: 0.04, line: 0.02 }); c.fillStyle = '#f3e7c8'; c.fill(disc(x, y, 0.055)); c.fillStyle = '#ffb52e'; c.fill(disc(x, y, 0.028)) }
  function round(x, y, r = 0.82) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) stool(x + dx * (r + 0.24) + rnd.in(-0.06, 0.06), y + dy * (r + 0.24) + rnd.in(-0.06, 0.06))
    thing(c, disc(x, y, r), '#80502c', { drop: 0.16 }); grain(c, disc(x, y, r), [x - r, y - r, r * 2, r * 2], rnd, { boards: 5 })
    c.strokeStyle = 'rgba(255,215,160,.2)'; c.lineWidth = 0.04; c.beginPath(); c.arc(x, y, r - 0.05, Math.PI * 0.95, Math.PI * 1.6); c.stroke()
    candle(x, y); mug(x - 0.42, y + 0.18); mug(x + 0.3, y - 0.42); plate(x + 0.36, y + 0.28); if (rnd() < 0.6) plate(x - 0.3, y - 0.36)
  }
  function long(x, y, w, h) {
    const flat = w > h
    for (const s of [0, 1]) {
      const b = flat ? [x + 0.1, s ? y + h + 0.12 : y - 0.46, w - 0.2, 0.34] : [s ? x + w + 0.12 : x - 0.46, y + 0.1, 0.34, h - 0.2]
      thing(c, box(...b, 0.04), '#8f6136'); grain(c, box(...b, 0.04), b, rnd, { across: !flat })
    }
    table(x, y, w, h)
    const n = Math.round(Math.max(w, h))
    for (let i = 0; i < n; i++) for (const s of [0.24, 0.76]) { const u = i + 0.5 + rnd.in(-0.15, 0.15), px = flat ? x + u * (w / n) : x + w * s, py = flat ? y + h * s : y + u * (h / n); if (rnd() < 0.55) plate(px, py); if (rnd() < 0.6) mug(px + (flat ? 0.27 : 0), py + (flat ? 0 : 0.27)) }
    candle(x + w / 2, y + h / 2)
  }
  function table(x, y, w, h, color = '#7c4c29') { const p = box(x, y, w, h, 0.05); thing(c, p, color, { drop: 0.16 }); grain(c, p, [x, y, w, h], rnd, { across: h > w, boards: 3 }) }
  function shelf(x, y, w, h, colors) {
    const p = box(x, y, w, h, 0.03); thing(c, p, '#5b371d', { drop: 0.14 }); grain(c, p, [x, y, w, h], rnd, { across: h > w })
    const long = Math.max(w, h)
    for (let i = 0.14; i < long - 0.1; i += rnd.in(0.15, 0.25)) { const px = w > h ? x + i : x + w / 2 + rnd.in(-0.06, 0.06), py = w > h ? y + h / 2 + rnd.in(-0.05, 0.05) : y + i; thing(c, disc(px, py, rnd.in(0.055, 0.085)), rnd.of(colors), { drop: 0.03, line: 0.016 }); c.fillStyle = 'rgba(255,255,255,.5)'; c.fill(disc(px - 0.02, py - 0.02, 0.016)) }
  }
  function bed(x, y) {
    thing(c, box(x, y, 1, 1.9, 0.05), '#5b371d', { drop: 0.14 }); thing(c, box(x + 0.07, y + 0.08, 0.86, 1.74, 0.08), '#d8cdb2', { drop: 0, line: 0.02 })
    thing(c, box(x + 0.15, y + 0.14, 0.7, 0.4, 0.14), '#f0e7d0', { drop: 0.04, line: 0.022 }); thing(c, box(x + 0.05, y + 0.68, 0.9, 1.16, 0.06), '#7b2f2a', { drop: 0.04, line: 0.025 }); thing(c, box(x + 0.05, y + 0.62, 0.9, 0.2, 0.05), '#c9b98e', { drop: 0.02, line: 0.02 })
  }

  // Hall
  hearth(1, 7, 2)
  round(8.5, 3.5); round(5.5, 13); round(9.5, 13)
  long(7.5, 7.5, 4, 1); long(12.5, 12, 1, 3)
  stool(4, 6.5); stool(4.5, 9.5)
  // Stairs up, by the north wall.
  for (let i = 0; i < 6; i++) { const p = box(1.15 + i * 0.5, 1.15, 0.5, 1.7, 0.01); thing(c, p, shade('#a3713f', 0.62 + i * 0.08), { drop: 0.05, line: 0.025 }); grain(c, p, [1.15 + i * 0.5, 1.15, 0.5, 1.7], rnd, { across: true }) }
  for (const y of [1.1, 2.82]) thing(c, box(1.1, y, 3.1, 0.12, 0.04), '#5b371d', { drop: 0.1 })
  // Bar: an L that closes the corner, with a gap at the bottom to walk in.
  const bar = poly([[11, 1.15], [11.8, 1.15], [11.8, 4.2], [14, 4.2], [14, 5], [11, 5]])
  thing(c, bar, '#6d3f20', { drop: 0.18, line: 0.045 }); grain(c, bar, [11, 1.15, 0.8, 3.05], rnd, { across: true, boards: 2 }); grain(c, bar, [11, 4.2, 3, 0.8], rnd, { boards: 2 })
  c.strokeStyle = 'rgba(224,173,96,.5)'; c.lineWidth = 0.035; c.stroke(poly([[11.1, 1.25], [11.7, 1.25], [11.7, 4.3], [13.9, 4.3], [13.9, 4.9], [11.1, 4.9]]))
  for (const y of [1.6, 2.6, 3.6]) stool(10.55, y)
  for (const x of [11.5, 12.5, 13.5]) stool(x, 5.45)
  for (const [x, y] of [[11.35, 1.9], [11.5, 2.9], [12.4, 4.55], [13.1, 4.7]]) mug(x, y)
  plate(11.4, 3.7); candle(13.6, 4.5)
  shelf(12.2, 1.2, 3.4, 0.45, ['#3e6b45', '#7a2f2a', '#c08a35', '#33506e', '#d9c8a0'])
  barrel(c, 15.35, 2.35, rnd, 0.38); barrel(c, 15.35, 3.2, rnd, 0.38)
  // By the walls
  barrel(c, 1.7, 15.3, rnd); barrel(c, 2.5, 15.4, rnd, 0.32); crate(c, 15.3, 15.35, rnd, 0.8, 0.08); barrel(c, 15.4, 9.5, rnd)
  for (const [x, y] of [[1.55, 4.3], [15.5, 7.6]]) { thing(c, disc(x, y, 0.3), '#8b5a33'); for (let i = 0; i < 13; i++) { const a = rnd() * TAU; at(c, x, y, a, () => thing(c, blob(0.22, 0, 0.13, { r: rnd, stretch: 1.6, rough: 0.05 }), rnd.of(['#4c6b2e', '#5d7c38', '#3f5a28']), { drop: 0.03, line: 0.016 })) } }

  function hearth(x, y, h) {
    thing(c, box(x - 0.1, y - 0.35, 1.05, h + 0.7, 0.06), '#6e675e', { drop: 0.16 })
    for (let i = 0; i < 9; i++) for (const [bx, on] of [[x + 0.68, 1], [x - 0.05, i < 1 || i > 7]]) if (on) thing(c, box(bx, y - 0.32 + i * 0.3, bx < x ? 0.72 : 0.25, 0.27, 0.05), shade('#8b8378', rnd.in(0.8, 1.12)), { drop: 0, line: 0.02 })
    thing(c, box(x, y, 0.68, h, 0.04), '#1c1411', { drop: 0 })
    for (const o of [0.45, 0.95, 1.5]) at(c, x + 0.36, y + o, rnd.in(-0.25, 0.25) + Math.PI / 2, () => thing(c, box(-0.38, -0.085, 0.76, 0.17, 0.06), '#4b2e19', { drop: 0, line: 0.02 }))
    fire(c, x + 0.36, y + 0.65, 0.3, rnd); fire(c, x + 0.38, y + 1.15, 0.38, rnd); fire(c, x + 0.34, y + 1.55, 0.22, rnd)
  }

  // Kitchen
  thing(c, box(20.6, 1.1, 2.3, 1.05, 0.05), '#6b645c', { drop: 0.16 }); thing(c, box(20.75, 1.2, 2, 0.75, 0.05), '#211815', { drop: 0 })
  fire(c, 21.3, 1.6, 0.27, rnd); fire(c, 22.2, 1.6, 0.27, rnd)
  thing(c, disc(21.3, 1.6, 0.3), '#3c3b3d', { drop: 0.08 }); c.fillStyle = '#a4642b'; c.fill(disc(21.3, 1.6, 0.22)); for (let i = 0; i < 6; i++) { c.fillStyle = rnd.of(['#d9a24a', '#6f7f35', '#c9502c']); c.fill(disc(21.3 + rnd.in(-0.13, 0.13), 1.6 + rnd.in(-0.13, 0.13), 0.035)) }
  table(18.5, 3.4, 3, 1.1, '#94683c')
  plate(18.9, 3.75); plate(19.4, 4.15); thing(c, blob(20.3, 3.95, 0.24, { r: rnd, stretch: 1.3, rough: 0.08 }), '#a86a33', { drop: 0.06, line: 0.025 }); at(c, 21.05, 3.9, 0.6, () => { thing(c, box(-0.22, -0.045, 0.3, 0.09, 0.02), '#c9ccce', { drop: 0.03, line: 0.016 }); thing(c, box(0.08, -0.03, 0.16, 0.06, 0.02), '#4b2e19', { drop: 0.03, line: 0.016 }) })
  shelf(17.2, 1.2, 2.8, 0.42, ['#b3763a', '#8c4a2b', '#c9b98e', '#77776f']); sack(c, 22.4, 5.7, rnd); sack(c, 21.85, 6.2, rnd, 0.27); sack(c, 22.5, 6.35, rnd, 0.25); barrel(c, 22.45, 4.7, rnd, 0.33)
  // Storeroom
  for (const [x, y] of [[16.7, 10.4], [17.5, 10.45], [22.45, 7.65], [22.45, 8.45]]) barrel(c, x, y, rnd)
  crate(c, 20.4, 10.4, rnd, 0.85, 0.05); crate(c, 21.35, 10.35, rnd, 0.9, -0.06); crate(c, 22.35, 10.3, rnd, 0.8); crate(c, 21.3, 10.25, rnd, 0.55, 0.5); sack(c, 19.4, 10.4, rnd); shelf(16.2, 7.35, 0.42, 1.5, ['#b3763a', '#8c4a2b', '#c9b98e'])
  // Back room
  bed(21.75, 11.2); bed(20.25, 11.2); table(18.5, 13, 2, 1.5, '#6d3f20'); candle(19.5, 13.75)
  for (const [x, y] of [[18, 13.75], [21, 13.75], [19.5, 14.95]]) stool(x, y)
  for (let i = 0; i < 6; i++) at(c, 19 + rnd.in(0, 1.1), 13.3 + rnd.in(0, 0.9), rnd() * 3, () => thing(c, box(-0.05, -0.075, 0.1, 0.15, 0.01), '#efe6cf', { drop: 0.02, line: 0.012 }))
  for (let i = 0; i < 9; i++) { c.fillStyle = INK; const x = 19.1 + rnd() * 0.9, y = 13.3 + rnd() * 0.9; c.fill(disc(x, y, 0.045)); c.fillStyle = '#e2b84d'; c.fill(disc(x, y, 0.032)) }
  chest(c, 22.4, 15.45, rnd); shelf(16.25, 14.3, 0.42, 1.5, ['#7a2f2a', '#33506e', '#3e6b45', '#b98f4a'])

  // Walls lie on the grid's lines. Gaps are doors: [x, y, length, is it upright].
  const T = 0.34
  const wall = (x0, y0, x1, y1) => {
    const up = x0 === x1, r = [x0 - T / 2, y0 - T / 2, x1 - x0 + T, y1 - y0 + T], p = box(...r, 0.03)
    thing(c, p, '#4a2e1b', { drop: 0.2, line: 0.045, dark: 0.75 }); grain(c, p, r, rnd, { across: up, boards: 2 })
    for (const [x, y] of [[x0, y0], [x1, y1]]) { const q = box(x - 0.23, y - 0.23, 0.46, 0.46, 0.04); thing(c, q, '#5f3d24', { drop: 0.08, line: 0.035 }); c.strokeStyle = 'rgba(255,215,160,.22)'; c.lineWidth = 0.02; c.stroke(box(x - 0.15, y - 0.15, 0.3, 0.3, 0.03)) }
  }
  const door = (x, y, up, open) => { at(c, x, y, (up ? Math.PI / 2 : 0) + open, () => { const p = box(0, -0.075, 0.95, 0.15, 0.03); thing(c, p, '#a06a38', { drop: 0.12, line: 0.03 }); grain(c, p, [0, -0.075, 0.95, 0.15], rnd); thing(c, disc(0.82, 0.11, 0.045), '#d8b45a', { drop: 0.02, line: 0.014 }) }) }
  for (const w of [[1, 1, 23, 1], [23, 1, 23, 16], [1, 1, 1, 16], [1, 16, 7, 16], [9, 16, 23, 16], [16, 1, 16, 5], [16, 6, 16, 13], [16, 14, 16, 16], [16, 7, 18, 7], [19, 7, 23, 7], [16, 11, 23, 11]]) wall(...w)
  thing(c, box(7.15, 15.9, 1.7, 0.62, 0.04), '#8d877c', { drop: 0.1 })
  door(7.1, 16, false, -1.35); at(c, 8.9, 16, Math.PI + 1.35, () => { const p = box(0, -0.075, 0.9, 0.15, 0.03); thing(c, p, '#a06a38', { drop: 0.12, line: 0.03 }); grain(c, p, [0, -0.075, 0.9, 0.15], rnd) })
  door(16, 5.1, true, 0.9); door(16, 13.1, true, -0.9); door(18.1, 7, false, 0.8)
  // Windows
  for (const [x, y, up] of [[6.5, 1], [9.5, 1], [4, 16], [12.5, 16], [19.5, 16], [23, 3.5, 1], [23, 13.5, 1], [1, 5, 1], [1, 12, 1]]) at(c, x, y, up ? Math.PI / 2 : 0, () => { thing(c, box(-0.6, -0.11, 1.2, 0.22, 0.02), '#8fb3bd', { drop: 0, line: 0.035 }); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(-0.5, -0.07, 0.35, 0.05); c.fillStyle = INK; for (const o of [-0.2, 0.2]) c.fillRect(o - 0.018, -0.11, 0.036, 0.22) })
  // In front of the door
  barrel(c, 6.4, 16.65, rnd, 0.33); crate(c, 9.8, 16.7, rnd, 0.7, 0.2)
  for (const [x, y] of [[13.4, 16.6], [2.4, 16.6]]) { thing(c, box(x, y, 1.7, 0.42, 0.04), '#8f6136'); grain(c, box(x, y, 1.7, 0.42, 0.04), [x, y, 1.7, 0.42], rnd, { boards: 2 }) }

  const lights = [[1.6, 8, 6.5, 1], [8.5, 3.5, 3.6, 0.9], [9.5, 8, 3.8, 0.9], [5.5, 13, 3.4, 0.9], [9.5, 13, 3.4, 0.9], [13, 13.5, 3.2, 0.9], [13.4, 4.4, 3.8, 0.9], [21.7, 1.7, 5, 1], [19.5, 13.7, 3.8, 0.95], [19.5, 9, 2.6, 0.5], [8, 17, 3.5, 0.6]]
  dark(c, '#6f5a58', 0.72, lights)
  glow(c, 1.7, 8, 5.2, '#ff8a2a', 0.42); glow(c, 21.7, 1.7, 3.2, '#ff8a2a', 0.32)
  for (const [x, y] of [[8.5, 3.5], [9.5, 8], [5.5, 13], [9.5, 13], [13, 13.5], [13.6, 4.5], [19.5, 13.75]]) glow(c, x, y, 1.7, '#ffb04a', 0.36)
  finish(c, { corners: 0.3 })
  return c.canvas
}
