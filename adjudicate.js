// CCA 2020 §§22–26. Local automatic review; see the coverage notes in README.
import { K, P, H, C, R, check, moves, after, x, y, from, to, crossed } from './rules.js'
const value = [0, 10000, 10, 10, 100, 200, 100, 5]
const val = (p) => value[Math.abs(p)]
function mateInOne(b, s) {
  for (let m of moves(b, s)) {
    let a = after(b, m)
    if (check(a, -s) && !moves(a, -s).length) return true
  }
  return false
}
// Static exchange on a single square, allowing either side to stop.
function exchange(b, s, t) {
  let best = 0
  for (let m of moves(b, s, -1, true)) {
    if (to(m) !== t) continue
    best = Math.max(best, val(b[t]) - exchange(after(b, m), -s, t))
  }
  return best
}
function threats(b, s) {
  let result = new Map()
  for (let m of moves(b, s, -1, true)) {
    let i = from(m),
      t = to(m),
      kind = b[i] * s,
      target = -b[t] * s
    if (kind === K || kind === P || (target === P && !crossed(t, -s))) continue
    if (kind === target && moves(b, -s, t).includes(t * 100 + i)) {
      let swap = after(b, t * 100 + i)
      if (!mateInOne(swap, s) && exchange(swap, s, i) === 0) continue
    }
    let next = after(b, m),
      reply = exchange(next, -s, t)
    if (reply >= val(b[t]) || mateInOne(next, -s)) continue
    const rooted = moves(next, -s, -1, true).some((n) => to(n) === t)
    result.set(m, { heavy: target === R || !rooted, gain: val(b[t]) - reply })
  }
  return result
}
// A "kill" is also a sequence of uninterrupted checks. Existential attack,
// universal defence. Bound the proof search to keep long games responsive.
function forcedMate(b, s, depth, budget) {
  if (--budget.left < 0) return false
  for (let m of moves(b, s)) {
    let a = after(b, m)
    if (!check(a, -s)) continue
    const replies = moves(a, -s)
    if (
      !replies.length ||
      (depth > 1 && replies.every((r) => forcedMate(after(a, r), s, depth - 1, budget)))
    )
      return true
  }
  return false
}
// Include discovered captures and forks after compulsory responses to check.
function forcingGain(b, s, depth, budget, first = true) {
  let best = 0
  if (--budget.left < 0) return 0
  for (let m of moves(b, s, -1, depth === 0)) {
    let t = to(m),
      a = after(b, m),
      target = val(b[t])
    if (depth && check(a, -s)) {
      let worst = Infinity
      for (let reply of moves(a, -s)) {
        const answer = after(a, reply)
        if (check(answer, s) && !moves(answer, s).length) {
          worst = -Infinity
          break
        }
        let n = target - val(a[to(reply)]) + forcingGain(after(a, reply), s, depth - 1, budget, false)
        worst = Math.min(worst, n)
        if (worst <= best) break
      }
      if (worst < Infinity) best = Math.max(best, worst)
    } else if (
      !first &&
      target &&
      target > best &&
      target - exchange(a, -s, t) > best &&
      !mateInOne(a, -s)
    ) {
      best = target - exchange(a, -s, t)
    }
  }
  return best
}
export function classify(prev, cur) {
  if (cur.check) return { type: '将', heavy: true }
  const s = prev.s,
    m = cur.m
  if (prev.check && prev.b[from(m)] === s) return { type: '闲' }
  if (forcedMate(cur.b, s, 4, { left: 1200 }) && !forcedMate(prev.b, s, 4, { left: 1200 }))
    return { type: '杀', heavy: true }
  let old = threats(prev.b, s),
    best
  for (let [n, info] of threats(cur.b, s)) {
    let before = old.get(from(n) === to(m) ? from(m) * 100 + to(n) : n)
    if (before && before.gain >= info.gain) {
      // Was a nominal capture impossible before this move? A general may
      // unpin a partner by escaping a forcing line (figs. 8 and 16).
      if (Math.abs(cur.b[to(m)]) === K) {
        const a = after(prev.b, n),
          b = after(cur.b, n)
        const risk = (q) =>
          forcedMate(q, -s, 4, { left: 700 }) ? 10000 : forcingGain(q, -s, 2, { left: 350 })
        if (risk(a) <= Math.max(info.gain, risk(b))) continue
      } else {
        // A joint attack becomes real if its indispensable partner escapes
        // capture, e.g. a rook serving as a cannon screen (fig. 25).
        if (!exchange(prev.b, -s, from(m)) || exchange(cur.b, -s, to(m))) continue
        let without = cur.b.slice()
        without[to(m)] = 0
        if (from(n) === to(m) || threats(without, s).has(n)) continue
        info.heavy = false
      }
    }
    if (!best || info.heavy) best = { type: '捉', heavy: info.heavy }
  }
  if (!best && Math.abs(prev.b[from(m)]) !== P) {
    const gain = forcingGain(cur.b, s, 2, { left: 500 })
    if (gain >= 10 && gain > forcingGain(prev.b, s, 2, { left: 500 }))
      return { type: '捉', heavy: gain >= 100 }
  }
  return best || { type: '闲' }
}
export function verdict(red, black, early) {
  let all = (a, t) => a.every((q) => q.type === t)
  let checkSide = +all(red, '将') - all(black, '将')
  if (checkSide) return { winner: -checkSide, reason: '长将' }
  const grade = (a) => (a.some((q) => q.type === '闲') ? 0 : a.every((q) => q.heavy) ? 2 : 1)
  let side = Math.sign(grade(red) - grade(black))
  if (!side) return { side: early ? 1 : 0, reason: early ? '前25回合循环' : '双方循环' }
  let a = side === 1 ? red : black
  return { side, reason: all(a, '捉') ? '长捉' : all(a, '杀') ? '长杀' : '连续攻打' }
}
function cycle(history) {
  let end = history.length - 1
  for (let d = 4; d * 3 <= history[end].quiet; d += 2) {
    if (history[end].m !== history[end - d].m) continue
    let ok = true
    for (let i = end; i > end - 2 * d; i--) {
      if (
        (history[i].m !== history[i - d].m && i !== end - 2 * d + 1) ||
        !history[i].b.every((p, j) => history[i - d].b[j] === p)
      ) {
        ok = false
        break
      }
    }
    if (ok) return d
  }
  return 0
}
// A return counts only with the same side to move. Keep the last three
// complete excursions so alternating routes cannot reset the clock.
function same(a, b) {
  return a.s === b.s && a.b.every((p, i) => p === b.b[i])
}
function returnSpan(h) {
  const end = h.length - 1,
    cur = h[end]
  let hits = 0
  for (let i = end - 4; i >= end - cur.quiet; i -= 2) {
    if (same(cur, h[i]) && ++hits === 3) return end - i
  }
  return 0
}
export function repeatedMoves(h) {
  const f = h.at(-1),
    result = new Set()
  for (let i = h.length - 1 - f.quiet; i < h.length - 1; i++) {
    if (same(f, h[i])) result.add(h[i + 1].m)
  }
  return [...result]
}
// §23.4: on request inspect nine rounds of alternating attacks. Count
// recurring destination points, not simply repeated board hashes.
export function claimMultiple(h) {
  let cur = h.at(-1)
  if (cur.quiet < 18 || cur.pending) return false
  const groups = [[], []],
    points = [new Map(), new Map()]
  for (let i = h.length - 18; i < h.length; i++) {
    let k = +(h[i].s === 1),
      p = to(h[i].m)
    groups[k].push(i)
    points[k].set(p, 1 + (points[k].get(p) || 0))
  }
  let repeated = points.map((p) => p.size >= 3 && [...p.values()].every((n) => n >= 2))
  if (!repeated.some(Boolean)) return false
  const grades = groups.map((g) => g.map((i) => classify(h[i - 1], h[i])))
  if (!grades.some((g, k) => repeated[k] && g.every((q) => q.type !== '闲'))) return false
  cur.claimed = true
  let v = verdict(...grades, h.length <= 51)
  if (v.winner !== undefined) {
    return v
  }
  cur.pending = { ...v, left: 4, d: 0 }
  return true
}
export function adjudicate(h) {
  let cur = h.at(-1),
    prev = h.at(-2),
    s = cur.s
  if (!moves(cur.b, s).length) return { winner: -s, reason: cur.check ? '将死' : '困毙' }
  if (!cur.b.some((p) => Math.abs(p) >= H)) return { winner: 0, reason: '双方无进攻子力' }
  if (!prev || cur.cap) return
  if (cur.quiet >= 120) {
    let extra = [0, 0]
    for (let j = h.length - 1; j >= h.length - cur.quiet; j--) if (h[j].check) extra[+(h[j].s > 0)]++
    if (cur.quiet - Math.max(0, extra[0] - 10) - Math.max(0, extra[1] - 10) >= 120)
      return { winner: 0, reason: '自然限着' }
  }
  if (prev.pending) {
    let { d, side, reason, left } = prev.pending
    if (d === 0) {
      if ((!side || side === prev.s) && classify(prev, cur).type === '闲') return
    } else {
      // Switching to another already played branch is not a fresh move.
      let repeated = false
      for (let i = h.length - 2 - prev.quiet; i < h.length - 2; i++) {
        if (h[i + 1].m === cur.m && same(prev, h[i])) {
          repeated = true
          break
        }
      }
      if (!repeated) return
    }
    if (left === 1) return { winner: -side, reason: reason + '未变着' }
    cur.pending = { d, side, reason, left: left - 1 }
    return
  }
  const exact = cycle(h)
  let d = exact || (cur.quiet >= 12 ? returnSpan(h) : 0)
  if (!d) return
  let red = [],
    black = []
  for (let i = h.length - d; i < h.length; i++) (h[i].s < 0 ? red : black).push(classify(h[i - 1], h[i]))
  let v = verdict(red, black, h.length <= 51)
  if (v.winner !== undefined) {
    // Non-periodic multi-point checks retain the nine-round claim window.
    if (!exact) {
      let checks = 0
      for (let j = h.length - 1; j > 0; j--) {
        if (h[j].s !== v.winner) continue
        if (!h[j].check || h[j].cap) break
        checks++
      }
      if (checks <= 9) return
    }
    return v
  }
  cur.pending = { ...v, d, left: 4 }
}
