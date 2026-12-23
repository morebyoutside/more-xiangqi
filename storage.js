export const defaults = {
  level: 2,
  human: 1,
  minutes: 0,
  theme: 0,
  music: false,
  fx: true,
  voice: true,
  track: 0,
  sound: 55,
  volume: 30,
  vibrate: false,
  dots: true,
}
export function settings(data) {
  let copy = { ...defaults }
  for (let [k, v] of Object.entries(data || {})) {
    if (typeof v !== typeof defaults[k]) continue
    if (
      typeof v === 'number' &&
      (!Number.isInteger(v) ||
        (v < 0 && k !== 'human') ||
        v > ({ level: 5, theme: 2, track: 2 }[k] ?? 100))
    )
      continue
    copy[k] = v
  }
  if (![1, -1, 0].includes(copy.human)) copy.human = 1
  if (![0, 3, 5, 10, 15, 30].includes(copy.minutes)) copy.minutes = 0
  return copy
}
export function read(key, backup, onFail) {
  try {
    return JSON.parse(localStorage.getItem('more.xq.' + key)) ?? backup
  } catch (e) {
    onFail?.(e)
    return backup
  }
}
export function save(key, value, onFail) {
  try {
    localStorage.setItem('more.xq.' + key, JSON.stringify(value))
    return true
  } catch (e) {
    onFail?.(e)
    return false
  }
}
