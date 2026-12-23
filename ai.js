import { moves, after, from, to, x, y, check, crossed, start, H, C, R, P, K } from './rules.js'
export const levels = ['入门', '简单', '普通', '困难', '高手', '大师']
export const budgets = [70, 160, 430, 950, 2100, 4400]
export const depths = [1, 2, 4, 6, 9, 14]
const values = [0, 20000, 205, 215, 420, 930, 455, 95],
  mate = 1e6
export const lines = [
  [7067, 120, 8869, 724, 8980, 807, 8071],
  [6467, 724, 8265, 120, 8172],
  [7067, 724, 8869, 120, 8988, 807],
  [6051, 2524, 7067, 120, 8869],
  [5647, 1921, 6467, 120, 8265],
  [8869, 120, 8265, 724],
  [8367, 724, 8265, 120],
  [6467, 1922, 8265, 120],
  [7067, 2522, 8869, 724],
]
export function book(b, history) {
  if (history.length > 6) return
  let list = lines.filter((l) => history.every((m, i) => m === l[i]) && l.length > history.length)
  if (!list.length) return
  let a = start
  for (let m of history) a = after(a, m)
  if (!a.every((p, i) => p === b[i])) return
  return list[Math.floor(Math.random() * list.length)][history.length]
}
const v = (p) => values[Math.abs(p)]
export function evaluate(b, s, advanced = true) {
  let score = 0,
    force = 0
  for (let p of b) if (Math.abs(p) >= H && Math.abs(p) < P) force++
  for (let i = 0; i < 90; i++) {
    let p = b[i]
    if (!p) continue
    let c = Math.sign(p),
      kind = c * p,
      rank = c === 1 ? 9 - y(i) : y(i),
      middle = 4 - Math.abs(x(i) - 4),
      n = v(p)
    if (kind === P) n += rank * 6 + (crossed(i, c) ? 72 + middle * 12 : 0) - (rank === 9 ? 60 : 0)
    if (advanced) {
      let their = b.indexOf(-c),
        dx = Math.abs(x(i) - x(their)),
        dist = dx + Math.abs(y(i) - y(their))
      if (kind === H)
        n += middle * 9 + Math.min(4, rank) * 5 + (force <= 5 ? 38 : 0) - (rank === 0 ? 22 : 0)
      if (kind === C) n += middle * 4 + (dx === 0 ? 16 : 0) - (force < 5 ? 32 : 0)
      if (kind === R) n += middle * 4 + (rank === 0 ? -20 : 10) + (dx === 0 ? 15 : 0)
      if (kind >= H) n += Math.max(0, 6 - dist) * (force < 6 ? 10 : 5)
      if (kind === K) n -= rank * 27 + (x(i) !== 4 ? 17 : 0)
    }
    score += n * c
  }
  return s * score
}
export function search(
  b,
  s,
  level,
  { ms = budgets[level], history = [], avoid = [], useBook = true, random = Math.random } = {},
) {
  const startTime = performance.now(),
    deadline = startTime + ms,
    timeout = Symbol()
  let root = moves(b, s)
  if (!root.length) return { move: null, depth: 0, nodes: 0 }
  if (root.some((m) => !avoid.includes(m))) root = root.filter((m) => !avoid.includes(m))
  const opening = level >= 2 && useBook && book(b, history)
  if (opening && root.includes(opening)) return { move: opening, depth: 0, nodes: 0, book: true }
  let nodes = 0,
    depth = 0,
    best = root[0],
    score = 0
  const tt = new Map(),
    killers = [],
    qmax = [0, 0, 2, 4, 6, 8][level]
  // Verify a forcing sequence against every legal defence in sparse endings.
  // Only the same board and remaining horizon may reuse a refutation.
  function checks(a, c, remaining, rootTurn, cutoff, failed) {
    if ((++nodes & 31) === 0 && performance.now() >= cutoff) throw timeout
    const key = String.fromCharCode(...a, remaining)
    if (failed.has(key)) return
    const choices = rootTurn ? root : moves(a, c)
    for (let m of choices) {
      const next = after(a, m)
      if (!check(next, -c)) continue
      const replies = moves(next, -c)
      if (
        !replies.length ||
        (remaining > 1 &&
          replies.every(
            (r) => checks(after(next, r), c, remaining - 1, false, cutoff, failed) !== undefined,
          ))
      )
        return m
    }
    if (failed.size < 12000) failed.add(key)
  }
  if (level >= 4 && b.filter(Boolean).length <= 14) {
    const cutoff = startTime + ms * 0.2,
      failed = new Set()
    try {
      for (let turns = 1; turns <= (level === 5 ? 6 : 4); turns++) {
        const found = checks(b, s, turns, true, cutoff, failed)
        if (found !== undefined)
          return {
            move: found,
            depth: 2 * turns - 1,
            nodes,
            score: mate - 2 * turns + 1,
            forced: true,
            elapsed: Math.round(performance.now() - startTime),
          }
      }
    } catch (e) {
      if (e !== timeout) throw e
    }
  }
  function order(a, ls, pv, ply) {
    function weight(m) {
      return m === pv ? 1e6 : a[to(m)] ? v(a[to(m)]) * 30 - v(a[from(m)]) : m === killers[ply] ? 500 : 0
    }
    return ls.sort((l, r) => weight(r) - weight(l))
  }
  function neg(a, c, d, alpha, beta, ply) {
    if ((++nodes & 127) === 1 && performance.now() >= deadline) throw timeout
    const inCheck = check(a, c),
      quiet = d <= 0 && !inCheck,
      alpha0 = alpha
    let key, entry
    if (d >= 2) {
      key = String.fromCharCode(c, ...a)
      entry = tt.get(key)
      if (
        entry &&
        entry.d >= d &&
        (entry.bound === 0 ||
          (entry.bound === 1 && entry.n >= beta) ||
          (entry.bound === -1 && entry.n <= alpha))
      )
        return entry.n
    }
    let ls = moves(a, c, -1, quiet)
    if (!ls.length && (!quiet || !moves(a, c).length)) return -mate + ply
    if (d <= 0) {
      let stand = evaluate(a, c, level >= 2)
      if (d <= -qmax || ply >= 22) return stand
      if (quiet) {
        if (stand >= beta) return stand
        alpha = Math.max(alpha, stand)
        if (!ls.length) return alpha
      }
    }
    let n = quiet ? alpha : -Infinity,
      pv
    for (let m of order(a, ls, entry?.move, ply)) {
      let z = -neg(after(a, m), -c, d - 1, -beta, -alpha, ply + 1)
      if (z > n) {
        pv = m
        n = z
      }
      alpha = Math.max(alpha, n)
      if (alpha >= beta) {
        if (!a[to(m)]) killers[ply] = m
        break
      }
    }
    if (key && tt.size < 36000 && Math.abs(n) < mate - 100)
      tt.set(key, { n, move: pv, d, bound: n >= beta ? 1 : n <= alpha0 ? -1 : 0 })
    return n
  }
  for (let d = 1; d <= depths[level]; d++) {
    let current = -Infinity,
      pick = best
    try {
      for (let m of order(b, root, best, 0)) {
        let n = -neg(after(b, m), -s, d - 1, -Infinity, level < 2 ? Infinity : -current, 1)
        if (level < 2) n += Math.floor(random() * (level === 0 ? 290 : 32))
        if (n > current) {
          current = n
          pick = m
        }
      }
    } catch (e) {
      if (e !== timeout) throw e
      break
    }
    best = pick
    score = current
    depth = d
    if (Math.abs(score) > mate - 100 || performance.now() >= deadline) break
  }
  return { move: best, depth, nodes, score, elapsed: Math.round(performance.now() - startTime) }
}
