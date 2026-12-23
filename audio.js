// Two detuned strings, short wooden resonances and a filtered noise transient.
const tunes = [
  [
    0,
    4,
    7,
    9,
    7,
    null,
    4,
    2,
    0,
    -5,
    0,
    2,
    4,
    null,
    2,
    null,
    7,
    9,
    12,
    14,
    12,
    9,
    7,
    null,
    4,
    7,
    2,
    4,
    0,
    null,
    null,
    null,
  ],
  [
    9,
    12,
    14,
    null,
    16,
    14,
    12,
    9,
    7,
    null,
    4,
    7,
    9,
    null,
    7,
    4,
    2,
    4,
    7,
    9,
    12,
    null,
    9,
    7,
    4,
    2,
    0,
    2,
    4,
    null,
    7,
    null,
  ],
  [
    0,
    null,
    -3,
    0,
    2,
    null,
    4,
    null,
    7,
    9,
    7,
    4,
    2,
    0,
    null,
    null,
    -5,
    0,
    2,
    4,
    7,
    null,
    4,
    2,
    0,
    null,
    2,
    0,
    -3,
    null,
    -5,
    null,
  ],
]
export const tracks = ['松间月', '流水行云', '晚钟']
let ctx,
  song,
  fx,
  noise,
  timer,
  index = 0,
  prefs
export function unlock(p) {
  if (!window.AudioContext && !window.webkitAudioContext) return
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    song = ctx.createGain()
    fx = ctx.createGain()
    song.connect(ctx.destination)
    fx.connect(ctx.destination)
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate)
    let samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++)
      samples[i] = (Math.random() - 0.5) * Math.exp(-i / (ctx.sampleRate * 0.008))
    sync(p)
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {})
}
function ring(bus, hz, len, amp, delay = 0, attack = 0.006) {
  let o = ctx.createOscillator(),
    g = ctx.createGain(),
    t = ctx.currentTime + delay
  o.frequency.value = hz
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(amp, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(bus)
  o.start(t)
  o.stop(t + len + 0.05)
}
function tick() {
  const tr = prefs.track,
    n = tunes[tr][index % 32],
    tempo = [930, 690, 1210][tr]
  if (n !== null) {
    let h = [220, 246.94, 196][tr] * 2 ** (n / 12)
    ring(song, h, 3.9, 0.19, 0, tr === 2 ? 0.24 : 0.013)
    ring(song, h * 2.003, 1.7, 0.048)
    ring(song, h * 1.004, 2.6, 0.038, 0.21)
    if (index % 4 === 0) ring(song, h / 2, 4.4, 0.09)
  }
  index++
  timer = setTimeout(tick, tempo)
}
export function sync(p) {
  if (!ctx) return
  prefs = p
  if (!p.fx || !p.voice || !p.sound || document.hidden) silence()
  clearTimeout(timer)
  fx.gain.setTargetAtTime(p.fx ? p.sound / 100 : 0, ctx.currentTime, 0.018)
  song.gain.setTargetAtTime(p.music ? p.volume / 100 : 0, ctx.currentTime, 0.12)
  if (p.music && !document.hidden) tick()
}
export function effect(id) {
  if (!ctx || !prefs.fx) return
  const melodies = {
    win: [392, 494, 587, 784],
    loss: [392, 330, 262],
    check: [330, 494],
    mate: [196, 294, 392, 587],
    start: [294, 440, 587],
  }
  if (melodies[id]) {
    melodies[id].forEach((hz, i) => ring(fx, hz, 1, 0.18, i * 0.13))
    return
  }
  let h = { tap: 850, select: 680, drop: 425, capture: 320 }[id] || 520
  let strength = id === 'tap' ? 0.18 : id === 'select' ? 0.32 : id === 'drop' ? 0.61 : 0.85
  let src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    g = ctx.createGain()
  src.buffer = noise
  filter.frequency.value = h * 5
  g.gain.value = strength
  src.connect(filter).connect(g).connect(fx)
  src.start()
  for (let k of [1, 1.64, 2.92]) ring(fx, h * k, 0.109 / k, (strength * 0.46) / k, 0, 0.001)
  if (id === 'capture') {
    const second = ctx.createBufferSource()
    second.buffer = noise
    second.connect(filter)
    second.start(ctx.currentTime + 0.085)
    ring(fx, h * 1.38, 0.16, 0.29, 0.085)
  }
}

import { calls } from './calls.js'
const clips = new Map()
const speaking = new Set()
let freeAt = 0
function silence() {
  for (const source of speaking) source.stop()
  speaking.clear()
  freeAt = 0
}
export function announce(capture,check) {
  if (!ctx || !prefs.fx || !prefs.voice || !prefs.sound || document.hidden) return
  if (freeAt > ctx.currentTime + 1.1) silence()
  let when = Math.max(ctx.currentTime + (capture ? 0.1 : 0.04),freeAt)
  for (const key of [capture && 'capture',check && 'check']) {
    if (!key) continue
    if (!clips.has(key)) {
      const raw = atob(calls[key])
      const samples = new DataView(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer)
      const clip = ctx.createBuffer(1,raw.length/2,24000)
      const channel = clip.getChannelData(0)
      for(let i=0;i<channel.length;i++)channel[i]=samples.getInt16(i*2,true)/32768
      clips.set(key,clip)
    }
    const source=ctx.createBufferSource()
    source.buffer=clips.get(key)
    source.connect(fx)
    speaking.add(source)
    source.onended=()=>speaking.delete(source)
    source.start(when)
    when+=source.buffer.duration+0.04
  }
  freeAt=when
}
