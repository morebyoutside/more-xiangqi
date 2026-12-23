// Red is positive. Row zero is Black's baseline. Encode a move as from * 100 + to.
export const K = 1,
  A = 2,
  E = 3,
  H = 4,
  R = 5,
  C = 6,
  P = 7
export const start = [
  -5,
  -4,
  -3,
  -2,
  -1,
  -2,
  -3,
  -4,
  -5,
  ...Array(9).fill(0),
  0,
  -6,
  0,
  0,
  0,
  0,
  0,
  -6,
  0,
  -7,
  0,
  -7,
  0,
  -7,
  0,
  -7,
  0,
  -7,
  ...Array(18).fill(0),
  7,
  0,
  7,
  0,
  7,
  0,
  7,
  0,
  7,
  0,
  6,
  0,
  0,
  0,
  0,
  0,
  6,
  0,
  ...Array(9).fill(0),
  5,
  4,
  3,
  2,
  1,
  2,
  3,
  4,
  5,
]
export const name = (p) => (p > 0 ? ' 帅仕相马车炮兵' : ' 将士象马车炮卒')[Math.abs(p)]
export const from = (m) => (m / 100) | 0,
  to = (m) => m % 100,
  x = (i) => i % 9,
  y = (i) => (i / 9) | 0
export const crossed = (i, s) => (s === 1 ? i < 45 : i >= 45)
export const pos = (a, b) => (a < 0 || a > 8 || b < 0 || b > 9 ? -1 : b * 9 + a)
const palace = (i, s) => x(i) >= 3 && x(i) <= 5 && (s === 1 ? y(i) >= 7 : y(i) <= 2)
const rays = [],
  jump = [],
  step = [],
  diagonal = [],
  eye = []
for (let i = 0; i < 90; i++) {
  let a = x(i),
    b = y(i)
  rays[i] = []
  jump[i] = []
  step[i] = []
  diagonal[i] = []
  eye[i] = []
  for (let [u, v] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    let line = []
    for (let j = 1; ; j++) {
      let t = pos(a + j * u, b + j * v)
      if (t < 0) break
      line.push(t)
    }
    rays[i].push(line)
    if (line.length) step[i].push(line[0])
    for (let d of [-1, 1]) {
      let t = pos(a + 2 * u + v * d, b + 2 * v + u * d)
      if (t >= 0) jump[i].push([t, line[0], pos(a + u + v * d, b + v + u * d)])
    }
    if (!u) continue
    for (let d of [-1, 1]) {
      let t = pos(a + u, b + d),
        z = pos(a + 2 * u, b + 2 * d)
      if (t >= 0) diagonal[i].push(t)
      if (z >= 0) eye[i].push([z, t])
    }
  }
}
// Reverse attack detection from the general, including the reverse horse leg.
export function check(b, s) {
  let k = b.indexOf(s)
  if (k === -1) return true
  for (let line of rays[k]) {
    let screen = false
    for (let j = 0; j < line.length; j++) {
      let t = line[j],
        p = -s * b[t]
      if (!p) continue
      if (screen) {
        if (p === C) return true
        break
      }
      if (
        p === R ||
        (p === K && x(t) === x(k)) ||
        (p === P && j === 0 && (t === k - 9 * s || y(t) === y(k)))
      )
        return true
      screen = true
    }
  }
  for (let [t, , leg] of jump[k]) if (b[t] === -s * H && !b[leg]) return true
  return false
}
export function moves(b, s, only = -1, captures = false) {
  const out = []
  let i
  function add(t) {
    if (t < 0 || b[t] * s > 0 || b[t] === -s || (captures && !b[t])) return
    const p = b[i],
      q = b[t]
    b[i] = 0
    b[t] = p
    if (!check(b, s)) out.push(100 * i + t)
    b[t] = q
    b[i] = p
  }
  for (i = only < 0 ? 0 : only; i < (only < 0 ? 90 : only + 1); i++) {
    const p = b[i] * s
    if (!(p > 0)) continue
    switch (p) {
      case K:
        for (let t of step[i]) if (palace(t, s)) add(t)
        break
      case A:
        for (let t of diagonal[i]) if (palace(t, s)) add(t)
        break
      case E:
        for (let [t, l] of eye[i]) if (!b[l] && !crossed(t, s)) add(t)
        break
      case H:
        for (let [t, l] of jump[i]) if (!b[l]) add(t)
        break
      case R:
      case C:
        for (let line of rays[i]) {
          let screen = false
          for (let t of line) {
            if (!b[t]) {
              if (!screen && !captures) add(t)
              continue
            }
            if (p === R || screen) {
              add(t)
              break
            }
            screen = true
          }
        }
        break
      case P:
        if (i - 9 * s < 90) add(i - 9 * s)
        if (crossed(i, s)) {
          if (x(i)) add(i - 1)
          if (x(i) < 8) add(i + 1)
        }
    }
  }
  return out
}
// Internal only, for already generated moves.
export function after(b, m) {
  let a = b.slice()
  a[to(m)] = a[from(m)]
  a[from(m)] = 0
  return a
}
export function legal(b, s, m) {
  return Number.isInteger(m) && m >= 0 && m <= 8989 && moves(b, s, from(m)).includes(m)
}
export function validate(b, s) {
  if (
    ![1, -1].includes(s) ||
    !Array.isArray(b) ||
    b.length !== 90 ||
    Array.from(b).some((p) => !Number.isInteger(p) || Math.abs(p) > P)
  )
    return '棋盘数据无效'
  for (let c of [1, -1]) {
    let count = Array(8).fill(0),
      files = new Set()
    for (let i = 0; i < 90; i++) {
      let p = b[i] * c,
        j = c > 0 ? 89 - i : i
      if (p <= 0) continue
      if (++count[p] > [0, 1, 2, 2, 2, 2, 2, 5][p]) return name(b[i]) + '的数量超限'
      if (
        (p === K && !palace(i, c)) ||
        (p === A && ![3, 5, 13, 21, 23].includes(j)) ||
        (p === E && ![2, 6, 18, 22, 26, 38, 42].includes(j))
      )
        return name(b[i]) + '的位置不合法'
      if (p === P && j < 45) {
        if (j < 27 || x(j) % 2 || files.has(x(j))) return '未过河的兵卒位置有误'
        files.add(x(j))
      }
    }
    if (count[K] !== 1) return '请放置双方将帅'
  }
  if (check(b, -s)) return '将帅照面或非行棋方正在被将军'
  return ''
}
export function notation(b, m) {
  const i = from(m),
    t = to(m),
    p = b[i],
    s = Math.sign(p),
    kind = p * s
  const num = (n) => (s > 0 ? '〇一二三四五六七八九'[n] : String(n)),
    file = (j) => num(s > 0 ? 9 - x(j) : x(j) + 1)
  let peers = []
  for (let j = x(i); j < 90; j += 9) if (b[j] === p) peers.push(j)
  if (s < 0) peers.reverse()
  let label = name(p) + file(i)
  if (peers.length > 1 && ![A, E].includes(kind)) {
    let n = peers.indexOf(i),
      size = peers.length
    let prefix = n === 0 ? '前' : n === size - 1 ? '后' : size === 3 ? '中' : num(n + 1)
    const others = b.map((v, j) => (v === p && x(j) !== x(i) ? x(j) : -1)).filter((j) => j >= 0)
    label = prefix + (new Set(others).size < others.length ? file(i) : name(p))
  }
  let advance = (y(i) - y(t)) * s
  return (
    label +
    (advance > 0 ? '进' : advance < 0 ? '退' : '平') +
    (x(i) === x(t) ? num(Math.abs(advance)) : file(t))
  )
}
