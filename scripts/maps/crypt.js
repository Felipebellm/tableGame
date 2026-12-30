// A ruined crypt: 28 x 20 squares. Entrance, a pillared hall, an altar, two rows of tombs and a hidden treasury.
function draw() {
  const c = sheet(28, 20), rnd = random(83)
  const rooms = [[1, 8, 7, 13], [9, 5, 19, 16], [21, 6, 27, 15], [2, 1, 8, 5], [2, 16, 8, 19], [22, 1, 27, 4], [11, 1, 17, 3]]
  const halls = [[6, 10, 10, 11], [18, 10, 22, 11], [4, 4, 5, 9], [4, 12, 5, 17], [24, 3, 25, 7], [13, 2, 15, 6], [7, 17, 14, 18], [13, 15, 14, 18]]
  const all = [...rooms, ...halls]
  const inside = (x, y) => { let d = 99; for (const r of all) d = Math.min(d, toBox(r, x, y)); return d }
  const stone = rgb('#837d78'), block = rgb('#69625d'), earth = rgb('#1b1716'), moss = rgb('#55673a')
  pixels(c, (x, y, out) => {
    const d = inside(x, y), n = fbm(x * 1.5, y * 1.5, 61, 4)
    if (d < 0) {
      const altar = toBox(rooms[2], x, y) < 0
      slabs(x, y, out, { seed: 62, color: altar ? rgb('#79757f') : stone, wear: 1.25 })
      toward(out, moss, 0.55 * smooth(0.12, 0.5, fbm(x * 0.55, y * 0.55, 64, 4) + smooth(-0.9, 0, d) * 0.14) * (0.65 + n * 0.5))
      const shadow = 0.5 + 0.5 * smooth(0, -0.55, d)
      out[0] *= shadow; out[1] *= shadow; out[2] *= shadow
    } else if (d < 0.5) {
      // Wall blocks, a course around every room.
      const u = Math.abs(Math.sin(x * 0.01)) + x * 1.25, v = y * 1.25
      const joint = Math.min(Math.abs((u % 1) - 0.5), Math.abs((v % 1) - 0.5))
      const id = hash(Math.floor(u + 0.5), Math.floor(v + 0.5), 65)
      const tone = (0.86 + (id - 0.5) * 0.34 + n * 0.26) * (0.42 + 0.58 * smooth(0.0, 0.05, joint)) * (1.12 - 0.4 * smooth(0.2, 0.5, d))
      set(out, block, tone)
      toward(out, moss, 0.35 * smooth(0.25, 0.6, n))
    } else {
      set(out, earth, 1 + n * 0.45)
      const [near, next] = worley(x * 1.1, y * 1.1, 66, 0.95)
      toward(out, [58, 51, 47], 0.4 * (1 - smooth(0.02, 0.09, next - near)) * (1 - smooth(0.5, 1.9, d)))
    }
    toward(out, [14, 10, 9], 0.95 * Math.max(1 - smooth(0.02, 0.055, Math.abs(d)), 1 - smooth(0.015, 0.05, Math.abs(d - 0.5))))
  })
  // Walls throw their shadow on the floor, to the right and down.
  c.save()
  const floor = new Path2D(); for (const [a, b, e, f] of all) floor.rect(a, b, e - a, f - b)
  c.clip(floor)
  const s = sheet(28, 20); s.fillStyle = '#080504'; s.fillRect(0, 0, 28, 20); s.globalCompositeOperation = 'destination-out'; s.fill(floor)
  c.globalAlpha = 0.62; c.filter = 'blur(9px)'; c.drawImage(s.canvas, 0.2, 0.26, 28, 20); c.filter = 'none'
  c.restore()

  function pillar(x, y, broken) {
    thing(c, box(x - 0.44, y - 0.44, 0.88, 0.88, 0.05), '#77706a', { drop: 0.2 })
    if (broken) { rubble(c, x + 0.35, y + 0.4, 0.75, 13, rnd, '#8d867d'); return }
    thing(c, disc(x, y, 0.36), '#9a938a', { drop: 0.14 })
    const g = c.createRadialGradient(x - 0.13, y - 0.14, 0, x, y, 0.36); g.addColorStop(0, '#c9c2b6'); g.addColorStop(1, '#7d766e'); c.fillStyle = g; c.fill(disc(x, y, 0.33))
    c.strokeStyle = 'rgba(25,18,14,.5)'; c.lineWidth = 0.018; c.stroke(disc(x, y, 0.25)); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; c.beginPath(); c.moveTo(x + Math.cos(a) * 0.26, y + Math.sin(a) * 0.26); c.lineTo(x + Math.cos(a) * 0.35, y + Math.sin(a) * 0.35); c.stroke() }
  }
  function tomb(x, y, open) {
    thing(c, box(x + 0.05, y + 0.06, 0.9, 1.88, 0.05), '#6f6963', { drop: 0.2 })
    if (open) {
      thing(c, box(x + 0.17, y + 0.18, 0.66, 1.64, 0.03), '#120d0c', { drop: 0 }); bones(c, x + 0.5, y + 0.9, rnd)
      at(c, x + 1.02, y + 1.2, 0.32, () => lid(-0.4, -0.88))
    } else lid(x + 0.1, y + 0.1)
  }
  function lid(x, y) {
    const p = box(x, y, 0.8, 1.78, 0.06); thing(c, p, '#989186', { drop: 0.1 })
    c.strokeStyle = 'rgba(35,28,22,.6)'; c.lineWidth = 0.025; c.stroke(box(x + 0.08, y + 0.08, 0.64, 1.62, 0.04))
    // A knight, carved
    const m = x + 0.4; c.fillStyle = '#b1aa9d'; c.lineWidth = 0.022; c.strokeStyle = 'rgba(35,28,22,.75)'
    for (const q of [disc(m, y + 0.34, 0.12), box(m - 0.2, y + 0.5, 0.4, 0.56, 0.12), box(m - 0.16, y + 1.06, 0.14, 0.52, 0.05), box(m + 0.02, y + 1.06, 0.14, 0.52, 0.05)]) { c.fill(q); c.stroke(q) }
    c.fillStyle = '#7f786d'; for (const q of [box(m - 0.025, y + 0.56, 0.05, 0.7, 0.02), box(m - 0.12, y + 0.68, 0.24, 0.05, 0.02)]) { c.fill(q); c.stroke(q) }
    for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(30,24,20,.25)'; c.fill(disc(x + rnd() * 0.8, y + rnd() * 1.78, rnd.in(0.006, 0.02))) }
  }
  function brazier(x, y, color) {
    thing(c, disc(x, y, 0.3), '#3d3835', { drop: 0.16 }); c.strokeStyle = '#8a7f73'; c.lineWidth = 0.03; c.stroke(disc(x, y, 0.25))
    if (color === 'cold') { for (const [k, q] of [[0.24, '#1f6f6b'], [0.17, '#46c9b8'], [0.09, '#dcfff6']]) { c.fillStyle = q; c.fill(blob(x, y, k, { r: rnd, rough: 0.25 })) } } else fire(c, x, y, 0.24, rnd)
  }
  function door(x, y, up) { at(c, x, y, up ? Math.PI / 2 : 0, () => { const p = box(-0.5, -0.12, 1, 0.24, 0.03); thing(c, p, '#7b4d2a', { drop: 0.12 }); grain(c, p, [-0.5, -0.12, 1, 0.24], rnd, { boards: 2 }); for (const o of [-0.36, 0.26]) thing(c, box(o, -0.13, 0.1, 0.26, 0.01), '#4b4846', { drop: 0, line: 0.016 }) }) }
  function steps(x, y, w, h, count, from, to) { for (let i = 0; i < count; i++) thing(c, box(x + (i * w) / count, y, w / count, h, 0.01), shade('#8d867e', mix(from, to, i / (count - 1))), { drop: 0.04, line: 0.026 }) }
  function web(x, y, dx, dy, r = 1) { c.strokeStyle = 'rgba(225,225,220,.4)'; c.lineWidth = 0.012; for (let i = 0; i < 5; i++) { const a = (i / 4) * Math.PI / 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx * Math.cos(a) * r, y + dy * Math.sin(a) * r); c.stroke() } for (const k of [0.3, 0.55, 0.8]) { c.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 4) * Math.PI / 2, p = [x + dx * Math.cos(a) * r * k, y + dy * Math.sin(a) * r * k]; if (i) { const b = ((i - 0.5) / 4) * Math.PI / 2; c.quadraticCurveTo(x + dx * Math.cos(b) * r * k * 0.88, y + dy * Math.sin(b) * r * k * 0.88, ...p) } else c.moveTo(...p) } c.stroke() } }

  // Entrance: stairs down from the west, daylight at the top
  steps(1, 10, 2.5, 1, 7, 1.25, 0.7)
  for (const y of [9.78, 11]) thing(c, box(1, y, 2.6, 0.22, 0.03), '#7d766e', { drop: 0.12 })
  for (const [x, y] of [[5.5, 8.6], [5.5, 12.4]]) brazier(x, y)
  rubble(c, 1.8, 12.3, 0.6, 9, rnd, '#8d867d'); bones(c, 4.5, 12.3, rnd); door(8, 10.5, true); door(20, 10.5, true)

  // Pillared hall: a sunken seal in the middle
  seal(14, 10.5)
  for (const x of [11.5, 16.5]) for (const y of [6.5, 9.5, 11.5, 14.5]) pillar(x, y, (x === 16.5 && y === 14.5) || (x === 11.5 && y === 6.5))
  function seal(x, y) {
    thing(c, disc(x, y, 2), '#5d5763', { drop: 0, line: 0.05 })
    c.save(); c.clip(disc(x, y, 2)); c.shadowColor = '#000'; c.shadowBlur = 40; c.shadowOffsetX = 12; c.shadowOffsetY = 16; c.strokeStyle = '#0b0809'; c.lineWidth = 0.12; c.stroke(disc(x, y, 2.05)); c.restore()
    c.strokeStyle = '#a58a4a'; c.lineWidth = 0.06; c.stroke(disc(x, y, 1.72)); c.stroke(disc(x, y, 1.32)); c.lineWidth = 0.045
    const star = [...Array(7)].map((_, i) => { const a = ((i * 3) / 7) * TAU - Math.PI / 2; return [x + Math.cos(a) * 1.32, y + Math.sin(a) * 1.32] }); c.stroke(poly(star)); c.stroke(disc(x, y, 0.42))
    c.lineWidth = 0.035
    for (let i = 0; i < 21; i++) at(c, x, y, (i / 21) * TAU, () => { c.beginPath(); const k = i % 5; c.moveTo(-0.07, -1.42); c.lineTo(-0.07, -1.62); if (k > 0) c.lineTo(0.06, -1.62); if (k > 1) c.lineTo(0.06, -1.5); if (k > 2) c.lineTo(-0.07, -1.5); if (k > 3) c.lineTo(0.07, -1.42); c.stroke() })
    for (let i = 0; i < 90; i++) { c.fillStyle = 'rgba(20,16,20,.3)'; const a = rnd() * TAU, d = rnd() * 1.9; c.fill(disc(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd.in(0.01, 0.04))) }
  }
  for (const [x, y] of [[9.6, 5.6], [18.4, 5.6], [9.6, 15.4], [18.4, 13.1]]) brazier(x, y)
  rubble(c, 17.9, 15.1, 1.1, 24, rnd, '#8d867d'); bones(c, 13, 14.6, rnd); bones(c, 15.4, 6.6, rnd)
  c.fillStyle = 'rgba(70,14,12,.5)'; c.fill(blob(12.6, 13.7, 0.42, { r: rnd, rough: 0.4 })); for (let i = 0; i < 12; i++) c.fill(disc(12.6 + rnd.in(-0.9, 0.9), 13.7 + rnd.in(-0.6, 0.6), rnd.in(0.02, 0.07)))

  // Altar room: a dais, the altar and a statue behind it
  thing(c, box(23, 8, 4, 5, 0.04), '#8b8691', { drop: 0.18, line: 0.045 }); thing(c, box(23.5, 8.5, 3.5, 4, 0.04), '#99949f', { drop: 0.12, line: 0.04 })
  for (let i = 1; i < 4; i++) { c.strokeStyle = 'rgba(25,20,26,.45)'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(23.5, 8.5 + i); c.lineTo(27, 8.5 + i); c.moveTo(23.5 + i, 8.5); c.lineTo(23.5 + i, 12.5); c.stroke() }
  thing(c, box(21, 10, 2, 1, 0.02), '#6e2226', { drop: 0.03, line: 0.03 }); c.strokeStyle = '#b3914c'; c.lineWidth = 0.04; c.strokeRect(20.95, 10.12, 2.05, 0.76)
  thing(c, box(24.1, 9.55, 0.9, 1.9, 0.04), '#b3adb5', { drop: 0.22, line: 0.045 }); thing(c, box(24.06, 9.95, 0.98, 1.1, 0.02), '#6e2226', { drop: 0.02, line: 0.025 }); thing(c, disc(24.55, 10.5, 0.19), '#c9a24c', { drop: 0.07, line: 0.028 }); c.fillStyle = '#35110f'; c.fill(disc(24.55, 10.5, 0.13))
  for (const y of [9.75, 11.28]) { thing(c, disc(24.55, y, 0.06), '#efe5cb', { drop: 0.03, line: 0.018 }); c.fillStyle = '#ffb52e'; c.fill(disc(24.55, y, 0.028)) }
  thing(c, box(25.85, 9.85, 1.05, 1.3, 0.06), '#6c6771', { drop: 0.2 }); thing(c, blob(26.4, 10.5, 0.42, { r: rnd, rough: 0.06, points: 10, stretch: 0.8 }), '#a49eaa', { drop: 0.14 }); for (const o of [-0.38, 0.38]) thing(c, blob(26.3, 10.5 + o, 0.17, { r: rnd, stretch: 1.6, rough: 0.05 }), '#8f8996', { drop: 0.06, line: 0.028 }); thing(c, disc(26.3, 10.5, 0.17), '#c0bac5', { drop: 0.08, line: 0.028 })
  for (const [x, y] of [[23.4, 7.3], [23.4, 13.7], [26.4, 8.7], [26.4, 12.3]]) brazier(x, y, 'cold')
  for (const [y] of [[6.5], [14.5]]) { pillar(21.6, y); pillar(26.4, y) }

  // Tombs
  for (const x of [2.3, 5.2, 6.8]) tomb(x, 1.5, x === 5.2)
  for (const x of [2.3, 5.6]) tomb(x, 16.5, x === 2.3)
  web(2, 1, 1, 1); web(8, 1, -1, 1); web(8, 19, -1, -1); web(1, 8, 1, 1); web(27, 15, -1, -1, 1.2)
  bones(c, 4.6, 18.3, rnd)
  // North alcove: offerings
  for (let i = 0; i < 9; i++) { const x = 11.5 + i * 0.62; thing(c, disc(x, 1.4, rnd.in(0.13, 0.2)), rnd.of(['#8c5a3a', '#6d6f63', '#9a7d4d', '#574a5c']), { drop: 0.08, line: 0.028 }); c.fillStyle = '#120d0c'; c.fill(disc(x, 1.4, 0.07)) }
  rubble(c, 16.4, 2.4, 0.5, 8, rnd, '#8d867d')
  // Treasury
  chest(c, 25.6, 1.5, rnd); chest(c, 26.5, 2.6, rnd, Math.PI / 2); crate(c, 22.6, 1.6, rnd, 0.75, 0.1)
  for (let i = 0; i < 190; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.75, x = 24.2 + Math.cos(a) * d * 1.2, y = 1.9 + Math.sin(a) * d * 0.7; c.fillStyle = INK; c.fill(disc(x, y, 0.052)); c.fillStyle = rnd.of(['#e2b84d', '#c9952f', '#f3d67c']); c.fill(disc(x, y, 0.04)) }
  for (const [x, y, q] of [[24.0, 1.7, '#b0323a'], [24.5, 2.1, '#3a7bb0'], [23.8, 2.15, '#3f9a62']]) thing(c, poly([[x, y - 0.09], [x + 0.08, y], [x, y + 0.09], [x - 0.08, y]]), q, { drop: 0.03, line: 0.018 })
  // The pit in the south passage
  thing(c, box(11, 17.04, 1, 0.92, 0.02), '#0a0707', { drop: 0, line: 0.05 }); c.fillStyle = '#5a534d'; for (let i = 0; i < 12; i++) { const x = 11.15 + (i % 4) * 0.23, y = 17.25 + Math.floor(i / 4) * 0.25; const p = poly([[x - 0.055, y + 0.07], [x, y - 0.09], [x + 0.055, y + 0.07]]); c.fill(p) }
  door(4.5, 5.25); door(4.5, 15.75); door(24.5, 4.75)

  dark(c, '#403c58', 0.6, [[0.5, 10.5, 6, 1], [5.5, 8.6, 4.2, 0.95], [5.5, 12.4, 4.2, 0.95], [14, 10.5, 5.5, 0.75], [9.6, 5.6, 4.4, 0.95], [18.4, 5.6, 4.4, 0.95], [9.6, 15.4, 4.4, 0.95], [18.4, 13.1, 4.4, 0.95], [24.5, 10.5, 5.5, 0.9], [24.5, 2.2, 3.4, 0.8], [5, 3, 4.6, 0.62], [5, 17.6, 4.6, 0.62], [14, 2, 3.5, 0.6], [11.5, 17.5, 2.6, 0.6]])
  for (const [x, y] of [[5.5, 8.6], [5.5, 12.4], [9.6, 5.6], [18.4, 5.6], [9.6, 15.4], [18.4, 13.1]]) glow(c, x, y, 2.5, '#ff8f33', 0.42)
  for (const [x, y] of [[23.4, 7.3], [23.4, 13.7], [26.4, 8.7], [26.4, 12.3]]) glow(c, x, y, 2.2, '#35c6b2', 0.36)
  glow(c, 0.8, 10.5, 3.6, '#ffe7b0', 0.35); glow(c, 14, 10.5, 2.4, '#8a6bd0', 0.16)
  finish(c, { corners: 0.25 })
  return c.canvas
}
