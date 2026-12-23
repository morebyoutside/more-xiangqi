import { start, after, to, check, legal, notation, validate } from './rules.js'
import { adjudicate, claimMultiple } from './adjudicate.js'
export function create(opts = {}, b = start, s = 1) {
  const problem = validate(b, s)
  if (problem) throw Error(problem)
  const config = { mode: 'ai', level: 2, human: 1, minutes: 0, ...opts }
  const h = [{ b: b.slice(), s, quiet: 0, check: check(b, s), times: [0, 0] }]
  return { config, h, times: [0, 0], offers: [0, 0], result: adjudicate(h) || null }
}
export function play(g, m) {
  let prev = g.h.at(-1),
    s = -prev.s
  if (g.result || !legal(prev.b, -s, m)) return false
  let b = after(prev.b, m),
    cap = prev.b[to(m)]
  g.h.push({
    m,
    b,
    s,
    cap,
    check: check(b, s),
    quiet: cap ? 0 : prev.quiet + 1,
    text: notation(prev.b, m),
    times: [...g.times],
  })
  g.result = adjudicate(g.h) || null
  return true
}
export function undo(g) {
  if (g.result || g.h.length < 2) return false
  let n = g.h.length - 2
  if (g.config.mode !== 'local' && g.h[n].s !== g.config.human) n--
  if (n < 0) return false
  g.h.length = n + 1
  g.times = [...g.h[n].times]
  return true
}
export function pack(g) {
  const { config, h, result, times, offers } = g
  return {
    config,
    b: h[0].b,
    s: h[0].s,
    result,
    times,
    offers,
    line: h.slice(1).map((t) => [t.m, ...t.times, ...(t.claimed ? [true] : [])]),
  }
}
const validPair = (a) =>
  Array.isArray(a) && a.length === 2 && a.every((t) => Number.isFinite(t) && t >= 0 && t < 1e12)
export function restore(data) {
  let { config, b, s, result, times, offers, line } = data
  if (
    !['ai', 'local', 'puzzle', 'custom'].includes(config.mode) ||
    ![1, -1].includes(config.human) ||
    ![0, 1, 2, 3, 4, 5].includes(config.level) ||
    ![0, 3, 5, 10, 15, 30].includes(config.minutes) ||
    !validPair(times) ||
    !validPair(offers) ||
    !Array.isArray(line) ||
    line.length > 5000
  )
    throw Error('存档格式错误')
  if (config.mode === 'puzzle' && (!Number.isInteger(config.id) || config.id < 0 || config.id >= 20))
    throw Error('关卡无效')
  if ('flip' in config && typeof config.flip !== 'boolean') throw Error('方向无效')
  const g = create(config, b, s)
  for (let [m, a, c, claimed] of line) {
    g.times = [a, c]
    if (!validPair(g.times) || !play(g, m)) throw Error('棋谱无效')
    if (claimed) {
      const v = claimMultiple(g.h)
      if (!v || g.result) throw Error('待判记录无效')
      if (v !== true) g.result = v
    }
  }
  if (result) {
    if (
      ![1, -1, 0].includes(result.winner) ||
      (!['认输', '超时', '协议和棋', '挑战失败'].includes(result.reason) &&
        result.reason !== g.result?.reason)
    )
      throw Error('结果无效')
    g.result = g.result || result
  }
  return { ...g, times, offers }
}
