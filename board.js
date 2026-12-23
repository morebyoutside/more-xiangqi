import { x, y, name, to, from, moves, pos } from './rules.js'
const el = (id) => document.getElementById(id),
  board = el('board'),
  pieces = el('pieces'),
  marks = el('marks')
let rotated = false
export function grid(flip) {
  rotated = flip
  let p = 'M74 74H886V986H74Z M380 80l200 200m0-200L380 280 M380 780l200 200m0-200L380 980'
  // Nine files, with a gap on the seven interior files only.
  for (let i = 80; i <= 980; i += 100) {
    p += 'M80 ' + i + 'h800'
    if (i < 980) p += 'M' + i + ' 80v400m0 100v400'
  }
  p += 'M80 480v100M880 480v100'
  for (let i of [19, 25, 27, 29, 31, 33, 35, 54, 56, 58, 60, 62, 64, 70]) {
    for (let a of [-1, 1])
      for (let b of [-1, 1]) {
        if (x(i) + a < 0 || x(i) + a > 8) continue
        p +=
          'M' +
          (80 + x(i) * 100 + a * 22) +
          ' ' +
          (80 + y(i) * 100 + b * 7) +
          'h' +
          -a * 15 +
          'v' +
          b * 15
      }
  }
  let labels = ''
  for (let file = 0; file < 9; file++)
    for (let top of [true, false]) {
      const text =
        top !== flip ? String(flip ? 9 - file : file + 1) : '九八七六五四三二一'[flip ? 8 - file : file]
      labels += '<text x="' + (80 + file * 100) + '" y="' + (top ? 28 : 1053) + '">' + text + '</text>'
    }
  el('surface').innerHTML =
    '<svg viewBox="0 0 960 1060"><path d="' +
    p +
    '" stroke-width="2.6" fill="none" stroke="currentColor"/><g text-anchor="middle" fill="currentColor"><g style="font:21px serif">' +
    labels +
    '</g><g style="font:72px Ink"><text x="275" y="554">楚 河</text><text x="685" y="554">汉 界</text></g></g></svg>'
}
const cell = (i, f) => (f ? 89 - i : i)
const style = (i, f) =>
  'left:' + (80 + 100 * x(cell(i, f))) / 9.6 + '%;top:' + (80 + 100 * y(cell(i, f))) / 10.6 + '%'
export function renderBoard(frame, flip, selected, hint, dots, animate = false) {
  let { b, m, s, check, cap } = frame,
    html = '',
    tags = ''
  const mark = (i, c) => (tags += '<i class="' + c + '" style="' + style(i, flip) + '"></i>')
  const piece = (p, i, c = '') =>
    '<div data-i="' +
    i +
    '" class="piece ' +
    (p > 0 ? 'red' : 'dark') +
    ' ' +
    c +
    '" style="' +
    style(i, flip) +
    '">' +
    name(p) +
    '</div>'
  b.forEach((p, i) => {
    if (p) html += piece(p, i, (i === selected ? 'selected ' : '') + (check && p === s ? 'danger' : ''))
  })
  if (m !== undefined) {
    mark(from(m), 'origin')
    mark(to(m), 'destination')
  }
  if (hint !== null) {
    mark(from(hint), 'suggest')
    mark(to(hint), 'suggest target')
  }
  if (selected >= 0 && dots)
    for (let n of moves(b, s, selected)) mark(to(n), b[to(n)] ? 'capture' : 'dot')
  if (animate && cap && !reduced()) html += piece(cap, to(m), 'taken')
  if (animate && cap) {
    const at = cell(to(m), flip)
    tags += '<span class="bite" style="' + style(to(m), flip) +
      ';--dx:' + (x(at) >= 7 ? '-155%' : '55%') +
      ';--dy:' + (y(at) === 0 ? '48%' : '-150%') + '">吃</span>'
  }
  pieces.innerHTML = html
  marks.innerHTML = tags
  if (animate && m !== undefined && !reduced()) {
    const a = cell(from(m), flip),
      z = cell(to(m), flip),
      u = pieces.clientWidth / 9.6
    let node = pieces.querySelector('[data-i="' + to(m) + '"]')
    node.style.zIndex = 4
    node.animate(
      [{ translate: (x(a) - x(z)) * u + 'px ' + (y(a) - y(z)) * u + 'px' }, { translate: '0px 0px' }],
      { duration: 175, easing: 'ease-out' },
    )
  }
}
const reduced = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.hardwareConcurrency <= 2
export function input(canDrag, tap, drop) {
  let active
  function square(e) {
    let r = pieces.getBoundingClientRect()
    const point = pos(
      Math.round((((e.clientX - r.left) / r.width) * 960 - 80) / 100),
      Math.round((((e.clientY - r.top) / r.height) * 1060 - 80) / 100),
    )
    return point < 0 ? -1 : cell(point, rotated)
  }
  function reset() {
    if (active?.node) {
      active.node.style.translate = ''
      active.node.classList.remove('drag')
    }
    active = null
  }
  board.onpointerdown = (e) => {
    if (active || !e.isPrimary || e.button !== 0) return
    let i = square(e)
    if (i < 0) return
    board.setPointerCapture(e.pointerId)
    active = {
      i,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      node: canDrag(i) && pieces.querySelector('[data-i="' + i + '"]'),
    }
  }
  board.onpointermove = (e) => {
    if (e.pointerId !== active?.id) return
    let dx = e.clientX - active.x,
      dy = e.clientY - active.y
    if (Math.hypot(dx, dy) > 7) active.moved = true
    if (active.moved && active.node) {
      active.node.classList.add('drag')
      active.node.style.translate = dx + 'px ' + dy + 'px'
    }
  }
  board.onpointerup = (e) => {
    if (e.pointerId !== active?.id) return
    let { moved, node, i } = active,
      t = square(e)
    reset()
    if (t < 0) return
    if (moved && node) drop(i, t)
    else if (!moved && i === t) tap(i)
  }
  board.onlostpointercapture = board.onpointercancel = (e) => {
    if (e.pointerId === active?.id) reset()
  }
  board.oncontextmenu = (e) => e.preventDefault()
}
