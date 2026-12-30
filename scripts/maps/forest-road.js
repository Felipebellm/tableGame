// A forest road: 30 x 20 squares. A bend, a stream with a bridge, a broken wagon and a camp off the road.
function draw() {
  const c = sheet(30, 20), rnd = random(29)
  const road = curve([[-1, 13.5], [4, 13.4], [9, 12.2], [14, 11.2], [19, 10.4], [24, 8], [31, 6.6]])
  const stream = curve([[20.6, -1], [19.4, 3], [19.9, 7], [18.7, 11], [17.4, 15], [18.2, 18], [17.6, 21]])
  const path = curve([[9.5, 12], [8.2, 9.4], [7, 6.4]])
  const G = [rgb('#5c7038'), rgb('#4a5d2e'), rgb('#7b7f42')], D = rgb('#96774d'), M = rgb('#6b5235'), W = [rgb('#3f7480'), rgb('#23505f')]
  const wet = (x, y) => toLine(stream, x, y) - 1.05 + fbm(x * 0.8, y * 0.8, 71, 3) * 0.32
  const way = (x, y) => Math.min(toLine(road, x, y) - 1.32, toLine(path, x, y) - 0.42, Math.hypot((x - 6.7) / 1.15, y - 5) - 2.3) + fbm(x * 0.9, y * 0.9, 51, 4) * 0.42
  pixels(c, (x, y, out) => {
    const big = fbm(x * 0.32, y * 0.32, 13, 4), n = fbm(x * 2.1, y * 2.1, 14, 4), fine = fbm(x * 12, y * 12, 15, 2)
    set(out, G[0], 0.92 + n * 0.22 + fine * 0.16)
    toward(out, G[1], smooth(-0.1, -0.5, big) * 0.8)
    toward(out, G[2], smooth(0.12, 0.55, big) * 0.6)
    const r = way(x, y) + fine * 0.07
    if (r < 0.35) {
      const rut = toLine(road, x, y)
      let tone = 0.95 + n * 0.17 + fine * 0.12
      tone -= 0.17 * (1 - smooth(0.05, 0.22, Math.abs(rut - 0.55 + n * 0.05)))
      const t = smooth(0.3, -0.12, r)
      toward(out, M, t * 0.75)
      toward(out, [D[0] * tone, D[1] * tone, D[2] * tone], smooth(0.05, -0.32, r))
    }
    const w = wet(x, y)
    if (w < 0.5) {
      toward(out, M, smooth(0.5, 0.1, w) * 0.75)
      if (w < 0.08) {
        const flow = fbm(x * 2.6, y * 0.75, 16, 4)
        const deep = smooth(-0.1, -0.95, w)
        const tone = 0.98 + flow * 0.3
        const color = [mix(W[0][0], W[1][0], deep) * tone, mix(W[0][1], W[1][1], deep) * tone, mix(W[0][2], W[1][2], deep) * tone]
        toward(out, color, smooth(0.08, -0.03, w))
        const line = Math.abs(fbm(x * 1.7 + 4, y * 0.55, 18, 3))
        toward(out, [200, 226, 224], 0.42 * (1 - smooth(0.0, 0.035, line)) * smooth(0, -0.3, w))
        toward(out, [214, 232, 226], 0.55 * (1 - smooth(0.0, 0.055, Math.abs(w + 0.06))))
      }
    }
  })
  const free = (x, y, room = 0) => way(x, y) > room && wet(x, y) > room
  // Grass, flowers, pebbles
  for (let i = 0; i < 15000; i++) {
    const x = rnd() * 30, y = rnd() * 20
    if (!free(x, y, 0.12)) continue
    c.strokeStyle = rnd.of(['rgba(150,166,84,.55)', 'rgba(36,50,20,.5)', 'rgba(104,128,58,.7)']); c.lineWidth = rnd.in(0.012, 0.026)
    const lean = rnd.in(-0.06, 0.06)
    for (const o of [-0.045, 0, 0.045]) { c.beginPath(); c.moveTo(x + o, y); c.quadraticCurveTo(x + o + lean * 0.3, y - 0.08, x + o * 2 + lean, y - rnd.in(0.1, 0.2)); c.stroke() }
  }
  for (let i = 0; i < 420; i++) { const x = rnd() * 30, y = rnd() * 20; if (!free(x, y, 0.4) || fbm(x * 0.6, y * 0.6, 90, 2) < 0.1) continue; const color = rnd.of(['#e9e2c0', '#d9b64a', '#b887b5', '#e9e2c0']); for (let k = 0; k < 5; k++) { c.fillStyle = color; c.fill(disc(x + Math.cos(k * 1.256) * 0.032, y + Math.sin(k * 1.256) * 0.032, 0.026)) } c.fillStyle = '#8a5a1c'; c.fill(disc(x, y, 0.02)) }
  for (let i = 0; i < 420; i++) { const x = rnd() * 30, y = rnd() * 20; if (way(x, y) > 0.05 || wet(x, y) < 0.1) continue; thing(c, blob(x, y, rnd.in(0.025, 0.075), { r: rnd, points: 7 }), shade('#9a8f7c', rnd.in(0.75, 1.15)), { drop: 0.02, line: 0.012 }) }

  // Bridge, across the stream along the road
  const bx = 18.95, by = 10.42
  at(c, bx, by, -0.2, () => {
    c.fillStyle = 'rgba(6,14,18,.5)'; c.fillRect(-1.8, -1.05, 3.8, 2.55)
    for (const y of [-1.05, 0.98]) { const p = box(-2.1, y, 4.2, 0.16, 0.03); thing(c, p, '#5a3a20', { drop: 0.1 }) }
    for (let i = 0; i < 14; i++) { const x = -1.98 + i * 0.284, o = rnd.in(-0.05, 0.05), p = box(x, -1.12 + o, 0.265, 2.28, 0.02); thing(c, p, shade('#93683d', rnd.in(0.82, 1.1)), { drop: 0.03, line: 0.02 }); grain(c, p, [x, -1.12 + o, 0.265, 2.28], rnd, { across: true }); c.fillStyle = 'rgba(20,12,8,.8)'; for (const y of [-0.92, 0.95]) c.fill(disc(x + 0.13, y, 0.022)) }
    for (const y of [-1.2, 1.12]) { const p = box(-2.1, y, 4.2, 0.13, 0.04); thing(c, p, '#6d4827', { drop: 0.14, line: 0.028 }); grain(c, p, [-2.1, y, 4.2, 0.13], rnd); for (const x of [-2.05, -0.1, 1.85]) thing(c, box(x, y - 0.06, 0.24, 0.24, 0.04), '#7d5531', { drop: 0.1, line: 0.03 }) }
  })

  // Camp
  campfire(c, 6.6, 5.2, rnd)
  log(5.1, 6.4, 1.7, 0.5); log(8.35, 4.9, 1.6, 1.45)
  tent(4.9, 3.3, -0.35, '#a08a5f'); tent(8.0, 2.75, 0.4, '#7c4a38')
  at(c, 5.2, 5.05, -0.2, () => { thing(c, box(-0.75, -0.33, 1.5, 0.66, 0.1), '#5a6b7c', { drop: 0.06 }); thing(c, box(-0.72, -0.24, 0.32, 0.48, 0.09), '#cfc3a2', { drop: 0.02, line: 0.02 }) })
  crate(c, 9.35, 3.8, rnd, 0.7, 0.3); sack(c, 9.3, 4.65, rnd, 0.25)
  // The wagon, on its side of the road, and what fell off
  wagon(9.4, 12.05, -0.32)
  crate(c, 11.7, 12.75, rnd, 0.7, 0.7); crate(c, 11.35, 10.9, rnd, 0.6, 0.2); barrel(c, 12.5, 11.95, rnd, 0.32); sack(c, 7.7, 13.6, rnd, 0.27); sack(c, 8.25, 13.95, rnd, 0.22)
  // A fallen tree half across the road, further on
  log(25.4, 8.8, 3.4, -1.05, 0.3)
  for (let i = 0; i < 5; i++) at(c, 26.15 + rnd.in(-0.2, 0.3), 7.45 + rnd.in(-0.3, 0.2), rnd() * TAU, () => { c.strokeStyle = INK; c.lineWidth = 0.09; c.beginPath(); c.moveTo(0, 0); c.lineTo(0.8, 0.1); c.stroke(); c.strokeStyle = '#6a4a2c'; c.lineWidth = 0.05; c.stroke() })

  function log(x, y, long, turn, r = 0.2) {
    at(c, x, y, turn, () => { const p = box(-long / 2, -r, long, r * 2, r * 0.6); thing(c, p, '#5f4227', { drop: 0.16 }); grain(c, p, [-long / 2, -r, long, r * 2], rnd, { dark: 0.55 }); at(c, long / 2 - r * 0.3, 0, 0, () => { const e = new Path2D(); e.ellipse(0, 0, r * 0.45, r * 0.92, 0, 0, TAU); thing(c, e, '#c39a63', { drop: 0, line: 0.025 }); c.strokeStyle = 'rgba(90,55,25,.7)'; c.lineWidth = 0.014; for (const k of [0.65, 0.35]) { const g = new Path2D(); g.ellipse(0, 0, r * 0.45 * k, r * 0.92 * k, 0, 0, TAU); c.stroke(g) } }) })
  }
  function tent(x, y, turn, color) {
    at(c, x, y, turn, () => {
      thing(c, poly([[-0.95, -1.15], [0.95, -1.15], [1.05, 1.1], [-1.05, 1.1]]), color, { drop: 0.24 })
      c.fillStyle = 'rgba(255,244,214,.2)'; c.fill(poly([[-0.95, -1.15], [0, -1.05], [0, 1.0], [-1.05, 1.1]])); c.fillStyle = 'rgba(25,14,6,.28)'; c.fill(poly([[0.95, -1.15], [0, -1.05], [0, 1.0], [1.05, 1.1]]))
      c.fillStyle = '#17100b'; c.fill(poly([[0, 0.25], [0.5, 1.12], [-0.5, 1.12]]))
      c.strokeStyle = 'rgba(30,18,8,.35)'; c.lineWidth = 0.018; for (const y of [-0.7, -0.2, 0.35]) { c.beginPath(); c.moveTo(-1, y); c.quadraticCurveTo(-0.5, y + 0.12, 0, y - 0.03); c.quadraticCurveTo(0.5, y + 0.12, 1, y); c.stroke() }
      c.strokeStyle = INK; c.lineWidth = 0.05; c.beginPath(); c.moveTo(0, -1.2); c.lineTo(0, 1.05); c.stroke()
      c.lineWidth = 0.016; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.beginPath(); c.moveTo(a, b * 1.1); c.lineTo(a * 1.4, b * 1.38); c.stroke(); c.fillStyle = INK; c.fill(disc(a * 1.4, b * 1.38, 0.035)) }
    })
  }
  function wagon(x, y, turn) {
    at(c, x, y, turn, () => {
      for (const [wx, wy, a] of [[-0.95, -0.98, 0], [0.95, -0.98, 0], [-0.95, 0.98, 0]]) at(c, wx, wy, a, () => thing(c, box(-0.5, -0.09, 1, 0.18, 0.05), '#57371d', { drop: 0.12 }))
      const p = box(-1.5, -0.8, 3, 1.6, 0.05); thing(c, p, '#8a5d34', { drop: 0.26 }); grain(c, p, [-1.5, -0.8, 3, 1.6], rnd, { boards: 5 })
      for (const b of [[-1.5, -0.86, 3, 0.16], [-1.5, 0.7, 3, 0.16], [-1.56, -0.8, 0.16, 1.6], [1.4, -0.8, 0.16, 1.6]]) thing(c, box(...b, 0.02), '#6b4425', { drop: 0.08, line: 0.028 })
      crate(c, -0.95, -0.25, rnd, 0.75, 0.05); barrel(c, -0.1, -0.35, rnd, 0.3); sack(c, -0.15, 0.35, rnd, 0.27)
      for (const o of [-0.32, 0.32]) thing(c, box(1.55, o - 0.05, 1.35, 0.1, 0.04), '#6b4425', { drop: 0.1, line: 0.024 })
    })
    at(c, 10.7, 13.45, 0, () => { c.save(); c.shadowColor = 'rgba(8,5,3,.6)'; c.shadowBlur = 10; c.shadowOffsetX = 8; c.shadowOffsetY = 10; c.strokeStyle = INK; c.lineWidth = 0.17; c.stroke(disc(0, 0, 0.48)); c.restore(); c.strokeStyle = '#6d4827'; c.lineWidth = 0.11; c.stroke(disc(0, 0, 0.48)); for (let i = 0; i < 4; i++) at(c, 0, 0, i * 0.785 + 0.2, () => thing(c, box(-0.43, -0.032, 0.86, 0.064, 0.01), '#7d5531', { drop: 0, line: 0.018 })); thing(c, disc(0, 0, 0.12), '#5a3a20', { drop: 0.02, line: 0.024 }) })
  }
  function bush(x, y, r) {
    c.save(); c.shadowColor = 'rgba(8,10,3,.6)'; c.shadowBlur = 14; c.shadowOffsetX = 9; c.shadowOffsetY = 12; c.fillStyle = INK; c.fill(blob(x, y, r * 1.02, { r: rnd, points: 14 })); c.restore()
    leaves(x, y, r, 24, ['#33461f', '#465d2a', '#5f7836', '#7f9548'], 0.36)
    if (rnd() < 0.5) for (let i = 0; i < 9; i++) { c.fillStyle = '#a5322c'; c.fill(disc(x + rnd.in(-r, r) * 0.6, y + rnd.in(-r, r) * 0.6, 0.034)) }
  }
  function leaves(x, y, r, count, colors, size) {
    for (let layer = 0; layer < 4; layer++) for (let i = 0; i < count * (1.1 - layer * 0.2); i++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * (0.96 - layer * 0.17), px = x + Math.cos(a) * d - r * 0.07 * layer, py = y + Math.sin(a) * d - r * 0.085 * layer, s = r * size * rnd.in(0.55, 1) * (1 - layer * 0.13)
      const p = blob(px, py, s, { r: rnd, rough: 0.24, points: 9 })
      c.fillStyle = shade(colors[layer], rnd.in(0.88, 1.1)); c.fill(p)
      c.strokeStyle = 'rgba(18,26,9,.4)'; c.lineWidth = 0.016; c.stroke(p)
    }
  }
  function tree(x, y, r) {
    const kinds = [['#26371a', '#364c22', '#4b652d', '#678040'], ['#2b3c1c', '#425325', '#5d6d30', '#7f8a43'], ['#20361f', '#2f4d2b', '#426638', '#5d824c']]
    c.save(); c.shadowColor = 'rgba(8,10,3,.72)'; c.shadowBlur = 34; c.shadowOffsetX = 26; c.shadowOffsetY = 34; c.fillStyle = '#18230f'; c.fill(blob(x - r * 0.05, y - r * 0.06, r * 0.93, { r: rnd, points: 20, rough: 0.09 })); c.restore()
    leaves(x, y, r, 36, rnd.of(kinds), 0.27)
  }
  // Rocks: cover beside the road and in the water
  for (const [x, y, r] of [[13.6, 8.7, 0.72], [14.6, 9.05, 0.42], [6.2, 15.7, 0.62], [5.4, 16.0, 0.36], [22.6, 11.2, 0.78], [23.6, 11.35, 0.45], [15.2, 14.6, 0.66], [22.2, 5.6, 0.6], [2.1, 10.9, 0.55], [27.2, 10.6, 0.5], [18.0, 13.6, 0.32], [17.5, 14.4, 0.24], [19.5, 5.2, 0.34], [20.1, 4.4, 0.25], [18.3, 17.2, 0.36], [21.2, 6.2, 0.3], [11.9, 17.7, 0.4]]) rock(c, x, y, r, rnd, '#84827a')
  for (const [x, y, r] of [[11.9, 9.2, 0.45], [12.7, 9.45, 0.34], [3.6, 11.0, 0.42], [4.2, 15.9, 0.4], [16.1, 8.8, 0.38], [24.7, 11.1, 0.42], [15.9, 13.5, 0.36], [21.9, 12.8, 0.45], [10.7, 3.2, 0.44], [3.2, 6.4, 0.45], [28.4, 9.9, 0.45], [23.2, 4.7, 0.42], [12.8, 15.1, 0.42], [8.4, 16.2, 0.4], [22.2, 15.6, 0.4]]) bush(x, y, r)
  // Trees: a wall of them around, a few near the road. Bigger ones last, on top.
  const trees = [[13.9, 6.6, 1.05], [16.6, 6.1, 1.2], [3.2, 16.9, 1.25], [9.9, 15.9, 1.15], [14.4, 16.6, 1.25], [21.3, 14.2, 1.15], [25.3, 13, 1.3], [23.3, 2.9, 1.2], [26.4, 4.0, 1.25], [1.6, 8.3, 1.25], [11.9, 5.4, 1.1], [28.9, 12.1, 1.2], [28.9, 3.2, 1.3], [16.4, 2.7, 1.35], [20.9, 17.3, 1.3], [6.8, 18.3, 1.35], [22.6, 8.0, 0.0]]
  for (let i = 0; i < 1600; i++) {
    const x = rnd.in(-0.6, 30.6), y = rnd.in(-0.6, 20.6), r = rnd.in(1.15, 1.85)
    const rim = Math.min(x, y, 30 - x, 20 - y)
    if (rim > 2.7 && fbm(x * 0.35, y * 0.35, 77, 2) < 0.28) continue
    if (!free(x, y, r + 0.2) || trees.some(([a, b, q]) => q && Math.hypot(a - x, b - y) < (q + r) * 0.8)) continue
    trees.push([x, y, r])
  }
  trees.sort((a, b) => a[2] - b[2]).forEach(([x, y, r]) => r && tree(x, y, r))

  dark(c, '#7d8a78', 0.25, [[6.6, 5.2, 5, 1], [14, 11, 8, 0.8], [26, 8, 6, 0.8]])
  glow(c, 6.6, 5.2, 3, '#ff8a2a', 0.42)
  glow(c, 0, 0, 22, '#ffe2a0', 0.16)
  finish(c, { corners: 0.34 })
  return c.canvas
}
