// A cave: 30 x 20 squares. Four chambers around a chasm with a rope bridge, an underground pool and a den.
function draw() {
  const c = sheet(30, 20), rnd = random(47)
  const rooms = [[4.6, 14.6, 3.1, 2.7], [13.4, 13.6, 4.4, 3.6], [6.6, 5.2, 3.9, 3.1], [16.4, 4.3, 3.3, 2.5], [24.6, 5.6, 3.7, 3.5], [24.2, 15.0, 3.9, 3.0]]
  const ways = [[[-1, 15.2], [4, 14.8]], [[6, 14.4], [11, 13.8]], [[5.2, 13], [5.0, 9.6], [6.2, 7]], [[9, 5.2], [14.6, 4.4]], [[18.4, 4.6], [22.5, 5.4]], [[13.2, 11], [14.6, 8.4], [16.2, 6]], [[16, 14], [21.6, 15]], [[24.6, 8], [25.4, 10.6], [24.4, 13]]].map((w) => curve(w))
  const chasm = curve([[10.6, 18.6], [12.1, 15.4], [14.4, 13.7], [16.2, 11.8], [17.8, 10]])
  const pool = (x, y) => (Math.hypot((x - 25.3) / 1.25, y - 4.9) - 1.75) + fbm(x * 0.9, y * 0.9, 33, 3) * 0.5
  const gap = (x, y) => toLine(chasm, x, y) - 0.95 + fbm(x * 1.1, y * 1.1, 37, 4) * 0.42
  const field = (x, y) => {
    let d = 9
    for (const [a, b, rx, ry] of rooms) d = soft(d, (Math.hypot((x - a) / rx, (y - b) / ry) - 1) * Math.min(rx, ry), 0.9)
    for (const w of ways) d = soft(d, toLine(w, x, y) - 1.12, 0.9)
    return d + fbm(x * 0.62, y * 0.62, 21, 4) * 0.85 + fbm(x * 2.6, y * 2.6, 22, 2) * 0.12
  }
  const floor = rgb('#7d6e5d'), cool = rgb('#5f6064'), wall = rgb('#6a5d50'), night = rgb('#14100f')
  pixels(c, (x, y, out) => {
    const d = field(x, y)
    const n = fbm(x * 1.6, y * 1.6, 23, 5), fine = fbm(x * 10, y * 10, 24, 2)
    if (d < 0) {
      const [near, next, id] = worley(x * 0.75 + n * 0.3, y * 0.75 + n * 0.3, 26, 0.95)
      const crack = smooth(0.0, 0.05, next - near)
      set(out, floor, 0.92 + n * 0.3 + fine * 0.12 + (id - 0.5) * 0.12)
      toward(out, cool, smooth(-0.15, 0.4, fbm(x * 0.3, y * 0.3, 25, 3)) * 0.75)
      const shadow = (0.8 + crack * 0.2) * (0.42 + 0.58 * smooth(0, -0.95, d))
      out[0] *= shadow; out[1] *= shadow; out[2] *= shadow
      const p = pool(x, y)
      if (p < 0.45) {
        toward(out, [52, 48, 44], smooth(0.45, 0.02, p) * 0.6)
        if (p < 0.05) {
          const deep = smooth(0, -1.5, p), ripple = fbm(x * 1.8, y * 1.8, 28, 3)
          toward(out, [mix(58, 14, deep) * (1 + ripple * 0.3), mix(140, 66, deep) * (1 + ripple * 0.3), mix(140, 88, deep) * (1 + ripple * 0.3)], smooth(0.05, -0.04, p))
          toward(out, [190, 236, 226], 0.45 * (1 - smooth(0, 0.03, Math.abs(ripple))) * smooth(0, -0.4, p) + 0.5 * (1 - smooth(0, 0.05, Math.abs(p + 0.05))))
        }
      }
      const g = gap(x, y)
      if (g < 0.4) {
        toward(out, [170, 152, 126], 0.4 * (1 - smooth(0.02, 0.16, Math.abs(g - 0.1))))
        if (g < 0) { const down = smooth(0, -0.7, g); const ledge = 0.5 + 0.5 * Math.sin(g * 20 + n * 6); toward(out, [mix(70, 7, down) * (0.75 + ledge * 0.4), mix(58, 6, down) * (0.75 + ledge * 0.4), mix(48, 10, down) * (0.75 + ledge * 0.4)], smooth(0, -0.05, g)) }
      }
    } else {
      // The rock face: lit lip, then into the dark.
      const lip = 1 - smooth(0.05, 0.75, d)
      const [near, next, id] = worley(x * 1.5 + n * 0.6, y * 1.5 + n * 0.6, 27, 0.95)
      const tone = (0.7 + n * 0.45 + fine * 0.12 + (id - 0.5) * 0.35) * (0.45 + 0.55 * smooth(0, 0.12, next - near))
      set(out, night, 1 + n * 0.5)
      toward(out, [wall[0] * tone, wall[1] * tone, wall[2] * tone], 0.95 * lip + 0.1 * (1 - smooth(0.7, 2.4, d)))
    }
    toward(out, [16, 11, 8], 0.92 * (1 - smooth(0.015, 0.06, Math.abs(d))))
  })
  const open = (x, y, room = 0.3) => field(x, y) < -room && pool(x, y) > 0.35 && gap(x, y) > 0.35

  function spike(x, y, r) {
    const n = 9, spots = [...Array(n)].map((_, i) => { const a = (i / n) * TAU, d = r * rnd.in(0.85, 1.12); return [x + Math.cos(a) * d, y + Math.sin(a) * d] })
    thing(c, poly(spots), '#6d6054', { drop: Math.min(0.3, r * 0.6) })
    const tip = [x - r * 0.12, y - r * 0.14]
    for (let i = 0; i < n; i++) { const k = (i + 1) % n, a = ((i + 0.5) / n) * TAU; c.fillStyle = shade('#8b7c6c', 0.86 - 0.42 * Math.cos(a - Math.PI * 0.25)); c.fill(poly([spots[i], spots[k], tip])) }
    c.strokeStyle = 'rgba(25,18,12,.45)'; c.lineWidth = 0.014; for (const k of [0.68, 0.38]) c.stroke(closed(spots.map(([a, b]) => [mix(tip[0], a, k), mix(tip[1], b, k)])))
    c.strokeStyle = INK; c.lineWidth = 0.032; c.stroke(poly(spots)); c.fillStyle = '#d8cbb5'; c.fill(disc(...tip, r * 0.09))
  }
  function shroom(x, y, r, color = '#4fc3b5') {
    thing(c, disc(x, y, r), shade(color, 0.72), { drop: 0.07, line: 0.024 })
    const g = c.createRadialGradient(x - r * 0.25, y - r * 0.3, 0, x, y, r); g.addColorStop(0, blend(color, '#ffffff', 0.62)); g.addColorStop(1, shade(color, 0.72)); c.fillStyle = g; c.fill(disc(x, y, r * 0.92))
    c.fillStyle = 'rgba(240,255,250,.8)'; for (let i = 0; i < 5; i++) c.fill(disc(x + rnd.in(-0.55, 0.55) * r, y + rnd.in(-0.55, 0.55) * r, r * 0.1))
  }
  function crystal(x, y, size, color) {
    for (let i = 0; i < 6; i++) at(c, x, y, (i / 6) * TAU + rnd.in(-0.3, 0.3), () => { const l = size * rnd.in(0.6, 1.1), w = size * 0.17; thing(c, poly([[0, -w], [l * 0.75, -w], [l, 0], [l * 0.75, w], [0, w]]), color, { drop: 0.06, line: 0.024 }); c.fillStyle = 'rgba(255,255,255,.42)'; c.fill(poly([[0, -w], [l * 0.75, -w], [l, 0], [0, 0]])) })
  }
  function pelt(x, y, turn, color, w = 1.5, h = 0.95) {
    at(c, x, y, turn, () => { const p = blob(0, 0, h / 2, { r: rnd, stretch: w / h, rough: 0.14, points: 14 }); thing(c, p, color, { drop: 0.05 }); c.save(); c.clip(p); for (let i = 0; i < 260; i++) { const px = rnd.in(-w / 2, w / 2), py = rnd.in(-h / 2, h / 2); c.strokeStyle = rnd() < 0.5 ? 'rgba(20,12,6,.35)' : 'rgba(255,230,190,.2)'; c.lineWidth = 0.014; c.beginPath(); c.moveTo(px, py); c.lineTo(px + 0.09, py + rnd.in(-0.03, 0.03)); c.stroke() } c.restore() })
  }

  for (let i = 0; i < 1300; i++) { const x = rnd() * 30, y = rnd() * 20; if (open(x, y, 0.05)) thing(c, blob(x, y, rnd.in(0.02, 0.085), { r: rnd, points: 7 }), shade('#8b7f70', rnd.in(0.65, 1.1)), { drop: 0.02, line: 0.012 }) }
  // Loose rock and spikes along the walls
  for (let i = 0; i < 2600; i++) { const x = rnd() * 30, y = rnd() * 20, d = field(x, y); if (d > -0.18 || d < -0.55 || !open(x, y, 0.18) || rnd() < 0.72) continue; if (rnd() < 0.3) spike(x, y, rnd.in(0.14, 0.32)); else if (rnd() < 0.5) rock(c, x, y, rnd.in(0.08, 0.26), rnd, '#786d61') }
  for (const [x, y, r] of [[8.3, 3.6, 0.5], [4.6, 6.6, 0.44], [18.1, 3.2, 0.42], [15.0, 5.2, 0.36], [22.3, 7.4, 0.5], [16.5, 15.2, 0.46], [11.2, 12.2, 0.48], [26.8, 13.5, 0.44], [22.2, 16.4, 0.42], [4.1, 12.9, 0.4], [5.3, 9.6, 0.34], [25.6, 10.4, 0.34]]) spike(x, y, r)
  for (const [x, y, r] of [[6.6, 16.2, 0.6], [7.3, 15.9, 0.34], [9.6, 14.9, 0.4], [16.1, 14.2, 0.4], [27.1, 8.0, 0.55], [21.6, 4.2, 0.42], [20.4, 14.2, 0.45], [2.6, 13.2, 0.42]]) rock(c, x, y, r, rnd, '#7d7468')

  // The rope bridge: over the chasm where the way from the entrance meets it
  at(c, 13.55, 14.35, -0.09, () => {
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(-1.75, -0.4, 3.7, 1.1)
    for (let i = 0; i < 17; i++) { const x = -1.8 + i * 0.213; if (i === 6 || i === 11) continue; const o = rnd.in(-0.045, 0.045), p = box(x, -0.47 + o, 0.16, 0.94, 0.02); at(c, 0, 0, rnd.in(-0.012, 0.012), () => { thing(c, p, shade('#8b6239', rnd.in(0.78, 1.1)), { drop: 0.05, line: 0.02 }); grain(c, p, [x, -0.47 + o, 0.16, 0.94], rnd, { across: true }) }) }
    for (const y of [-0.5, 0.5]) { for (const [w, color] of [[0.085, INK], [0.045, '#b99b66']]) { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(-1.95, y); c.quadraticCurveTo(0, y * 0.82, 1.95, y); c.stroke() } for (const x of [-1.95, 1.95]) thing(c, disc(x, y, 0.12), '#5f3f22', { drop: 0.1, line: 0.03 }) }
  })

  // The den, south east: whoever lives here
  campfire(c, 24.2, 15.2, rnd)
  pelt(22.6, 14.3, 0.5, '#6b4a2d'); pelt(26.1, 15.9, -0.4, '#7d6a4d'); pelt(24.1, 16.9, 0.1, '#54402c'); chest(c, 26.6, 14.8, rnd, 0.35); crate(c, 25.9, 17.0, rnd, 0.7, 0.4); barrel(c, 22.2, 15.4, rnd, 0.3); bones(c, 23.1, 13.4, rnd)
  // North west: an old nest
  bones(c, 7.6, 5.6, rnd); bones(c, 5.6, 4.7, rnd)
  for (const [x, y] of [[6.1, 6.0], [6.45, 6.2], [6.2, 6.42]]) { thing(c, blob(x, y, 0.2, { r: rnd, rough: 0.04, stretch: 1.2 }), '#c9c2a5', { drop: 0.07, line: 0.028 }); c.fillStyle = 'rgba(255,255,255,.4)'; c.fill(disc(x - 0.05, y - 0.06, 0.045)) }
  // Lights of their own: mushrooms and crystals
  const lit = []
  for (const [x, y, n] of [[23.0, 3.6, 7], [27.0, 7.1, 6], [22.9, 6.4, 5], [9.2, 6.9, 5], [15.3, 2.9, 5], [15.1, 9.0, 4], [6.0, 12.4, 4]]) { lit.push([x, y, '#3fd0bd']); for (let i = 0; i < n; i++) { const px = x + rnd.in(-0.5, 0.5), py = y + rnd.in(-0.42, 0.42); if (field(px, py) < -0.1 && pool(px, py) > 0) shroom(px, py, rnd.in(0.08, 0.2)) } }
  for (const [x, y, s] of [[17.6, 4.9, 0.55], [18.2, 5.35, 0.32], [4.0, 3.9, 0.45], [12.0, 16.0, 0.4]]) { if (field(x, y) < 0 && gap(x, y) > 0) { crystal(x, y, s, '#8a6bd0'); lit.push([x, y, '#9a7bf0']) } }
  // Torch by the den's way in
  for (const [x, y] of [[20.0, 15.6], [10.2, 12.9]]) { thing(c, disc(x, y, 0.13), '#3a2616', { drop: 0.08, line: 0.028 }); fire(c, x, y, 0.15, rnd) }

  dark(c, '#3c3a52', 0.62, [[0, 15.2, 7, 1], [24.2, 15.2, 5.6, 1], [20, 15.6, 3, 0.8], [10.2, 12.9, 3.6, 0.9], [25.3, 5, 5, 0.75], [13.5, 13.5, 5, 0.5], [6.6, 5.2, 4.5, 0.55], [16.4, 4.3, 4, 0.6], ...lit.map(([x, y]) => [x, y, 2, 0.6])])
  glow(c, -0.5, 15.2, 6, '#ffe7b0', 0.42); glow(c, 24.2, 15.2, 4, '#ff8a2a', 0.45)
  for (const [x, y] of [[20, 15.6], [10.2, 12.9]]) glow(c, x, y, 2.2, '#ff9a3a', 0.42)
  glow(c, 25.3, 4.9, 3.4, '#2aa79c', 0.26)
  for (const [x, y, color] of lit) glow(c, x, y, 1.5, color, 0.32)
  finish(c, { corners: 0.25 })
  return c.canvas
}
