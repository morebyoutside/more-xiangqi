import { claimMultiple, repeatedMoves } from './adjudicate.js'
import { name, from, to, start, check, legal, notation, validate } from './rules.js'
import { create, play, undo, pack, restore } from './game.js'
import { settings, save, read } from './storage.js'
import { levels, evaluate } from './ai.js'
import { Engine } from './task.js'
import { input, grid, renderBoard } from './board.js'
import { puzzles } from './puzzles.js'
import { icon, btn } from './icons.js'
import { unlock, effect, tracks, sync, announce } from './audio.js'

const $ = (q) => document.querySelector(q),
  dialog = $('dialog'),
  ai = new Engine()
const modes = {
  ai: '人机对弈',
  local: '双人对弈',
  puzzle: '残局挑战',
  edit: '自由摆局',
  review: '棋局复盘',
}
const sides = (s) => (s === 1 ? '红方' : '黑方'),
  idx = (s) => (s === 1 ? 0 : 1)
const primary = (id, title) => btn(id, title, '', 'primary wide')
const round = (id, title, art = id) => btn(id, title, art, 'round', true)
const choice = (id, title, active) => btn(id, title, '', active ? 'chosen' : '')
const choices = (a, cols = 3) =>
  '<div class="choices" style="grid-template-columns:repeat(' + cols + ',1fr)">' + a.join('') + '</div>'
const pad = (n) => String(n).padStart(2, '0')
const format = (t) => pad(Math.floor(t / 60000)) + ':' + pad(Math.floor(t / 1000) % 60)
let toastTimer,
  storageProblem = false,
  animationTimer
function notice(t, ms = 2000) {
  clearTimeout(toastTimer)
  $('#notice').textContent = t
  $('#notice').className = 'show'
  toastTimer = setTimeout(() => ($('#notice').className = ''), ms)
}
function failed() {
  storageProblem = true
  notice('本地存储不可用或数据损坏，请检查浏览器设置', 4500)
}
const write = (k, v) => save(k, v, failed)
let pref = settings(read('options', {}, failed)),
  archive = read('archive', [], failed),
  solved = read('solved', [], failed),
  stats = read('stats', null, failed)
if (!Array.isArray(archive)) archive = []
else
  archive = archive
    .filter((a) => Number.isFinite(a?.date) && typeof a?.data?.config?.mode === 'string')
    .slice(0, 100)
if (!Array.isArray(solved)) solved = []
else solved = solved.filter((n) => Number.isInteger(n) && n >= 0 && n < 20)
if (
  !Array.isArray(stats) ||
  stats.length !== 6 ||
  stats.some((a) => !Array.isArray(a) || a.length !== 3 || !a.every(Number.isSafeInteger))
)
  stats = levels.map(() => [0, 0, 0])
let g = create({ level: pref.level }),
  flip = false,
  review = null,
  cursor = 0,
  editor = null,
  brush = 5,
  selected = -1,
  hint = null,
  locked = false,
  jobTimer,
  autoTimer,
  draft,
  confirmAction,
  stamp = performance.now(),
  started = false
try {
  const data = read('session', null, failed)
  if (data) {
    g = restore(data)
    if (g.config.mode === 'puzzle' && !puzzles[g.config.id]) throw Error('关卡错误')
    flip = g.config.flip ?? g.config.human === -1
    started = g.h.length > 1 || g.config.human === -1 || g.config.minutes > 0
  }
} catch {
  failed()
  g = create({ level: pref.level })
}
const current = () => g.h.at(-1)
const view = () => (editor ? 'edit' : review ? 'review' : 'live')
const human = () => g.config.mode === 'local' || current().s === g.config.human
const active = () => !editor && !review && !dialog.open && !document.hidden && !g.result
const allowed = () => active() && !locked && human()
const persist = () => write('session', pack(g))
const puzzle = () => (g.config.mode === 'puzzle' ? puzzles[g.config.id] : null)
const follows = () => puzzle() && g.h.slice(1).every((q, i) => puzzle().line[i] === q.m)
let bannerTimer, resultTimer
function clearBattle() {
  clearTimeout(bannerTimer)
  clearTimeout(resultTimer)
  document.querySelector('.battle')?.remove()
}
function battle(mate) {
  const banner = document.createElement('div')
  const duration = mate ? 1450 : 820
  banner.className = mate ? 'battle mate' : 'battle'
  banner.setAttribute('role','status')
  banner.style.setProperty('--duration',duration+'ms')
  banner.innerHTML = (mate ? '<i></i><i></i>' : '') + '<b>'+(mate ? '绝杀' : '将军')+'</b>'
  $('#board').append(banner)
  bannerTimer = setTimeout(()=>banner.remove(),duration)
  return duration
}
function stop() {
  clearBattle()
  ai.cancel()
  clearTimeout(jobTimer)
  clearInterval(autoTimer)
  autoTimer = null
}
function show(title, html, closable = true) {
  stop()
  dialog.innerHTML =
    '<div class="row"><h2>' +
    title +
    '</h2>' +
    (closable ? round('close', '关闭') : '') +
    '</div>' +
    html
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function close() {
  dialog.close()
  stamp = performance.now()
  render()
  schedule()
}
dialog.oncancel = (e) => {
  e.preventDefault()
  close()
}
dialog.onclick = (e) => {
  if (e.target === dialog) {
    let r = dialog.getBoundingClientRect()
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) close()
  }
}
function ask(title, text, fn) {
  confirmAction = fn
  show(
    title,
    '<p>' +
      text +
      '</p><div class="list">' +
      btn('close', '取消') +
      btn('confirm', '确定', '', 'primary') +
      '</div>',
  )
}
function replace(fn) {
  if (g.h.length > 1 && !g.result)
    ask('结束当前对局？', '新对局将覆盖未完成的棋局，当前棋谱会存入对局记录。', () => {
      storeHistory()
      fn()
    })
  else fn()
}
function tools() {
  document.body.dataset.theme = pref.theme
  $('#tools').innerHTML =
    round('music', pref.music ? '关闭音乐' : '开启音乐', pref.music ? 'music' : 'mute') +
    round('settings', '设置') +
    round('expand', '沉浸模式') +
    round('menu', '菜单')
}
function role(s, config) {
  if (config.mode === 'local') return sides(s) + '棋手'
  return config.human === s ? '我方' : config.mode === 'puzzle' ? '守方' : '电脑'
}
function player(el, s, frame, game) {
  let cfg = game.config,
    turn = frame.s === s && !game.result && !review
  let bot = cfg.mode !== 'local' && cfg.human !== s
  let label = role(s, cfg)
  let status = game.result
    ? '已结束'
    : turn
      ? frame.check
        ? '被将军'
        : bot
          ? '思考中…'
          : '行棋中'
      : '等待中'
  if (review) status = '复盘中'
  else if (game.result) status = game.result.winner === s ? '获胜' : game.result.winner ? '负' : '和棋'
  else if (frame.pending && (!frame.pending.side || frame.pending.side === s)) status = '应变着'

  let tag =
    bot && !review && !game.result && cfg.mode !== 'puzzle'
      ? '<button class="tag" data-act="level">' + levels[cfg.level] + icon('down') + '</button>'
      : ''
  if (cfg.mode === 'puzzle') tag = '<span class="tag">第 ' + (cfg.id + 1) + ' 关</span>'
  let caps = game.h
    .slice(1, review ? cursor + 1 : game.h.length)
    .map((f) => f.cap)
    .filter((p) => p * s < 0)
  if (caps.length && !review) status += ' · 吃 ' + caps.length + ' 子'
  el.className = 'person' + (turn ? ' turn' : '')
  el.innerHTML =
    '<div class="avatar ' +
    (s > 0 ? 'r' : '') +
    '">' +
    name(s) +
    '</div><div class="player"><div class="caption">' +
    label +
    tag +
    '</div><div class="status">' +
    status +
    '</div></div><div class="time">' +
    icon('clock') +
    '<span data-clock="' +
    s +
    '"></span></div>'
}
function clocks() {
  const game = review || g,
    times = review ? game.h[cursor].times : g.times,
    limit = game.config.minutes * 60000
  for (let node of document.querySelectorAll('[data-clock]')) {
    let t = times[idx(Number(node.dataset.clock))]
    node.textContent = format(limit ? Math.max(0, limit - t) : t)
    node.classList.toggle('redtext', limit > 0 && limit - t < 30000)
  }
}
function tick() {
  const now = performance.now(),
    delta = Math.max(0, now - stamp)
  stamp = now
  if (!active() || !started) return
  let s = current().s,
    i = idx(s),
    limit = g.config.minutes * 60000
  g.times[i] += delta
  if (limit && g.times[i] >= limit) {
    g.times[i] = limit
    g.result = { winner: -s, reason: '超时' }
    finish()
  }
  clocks()
}
function logHTML(game, index) {
  let text = '',
    offset = game.h[0].s === -1 ? 1 : 0
  for (let i = 1 - offset; i < game.h.length; i += 2) {
    let cell = (j) =>
      j > 0 && game.h[j]
        ? btn('jump:' + j, game.h[j].text, '', index === j ? 'chosen' : '')
        : '<span></span>'
    text +=
      '<div class="logrow"><small>' +
      Math.ceil((i + offset) / 2) +
      '</small>' +
      cell(i) +
      cell(i + 1) +
      '</div>'
  }
  return (
    text ||
    '<div class="empty"><svg viewBox="0 0 108 76" fill="none" stroke="currentColor" stroke-width="1.4"><g transform="rotate(12 73 28)"><circle cx="73" cy="28" r="24"/><circle cx="73" cy="28" r="20"/><text x="73" y="38" style="font:30px Ink" fill="currentColor" stroke="none" text-anchor="middle">将</text></g><g transform="rotate(-14 35 44)"><circle cx="35" cy="44" r="27" fill="var(--strong)"/><circle cx="35" cy="44" r="23"/><text x="35" y="55" style="font:32px Ink" fill="currentColor" stroke="none" text-anchor="middle">帅</text></g></svg>' +
      sides(game.h[0].s) +
      '先行</div>'
  )
}
function taken(game, n) {
  const caps = game.h
    .slice(1, n + 1)
    .map((q) => q.cap)
    .filter(Boolean)
  return [1, -1]
    .map(
      (s) =>
        '<div class="row"><small>' +
        sides(s) +
        '已吃</small><span class="' +
        (s < 0 ? 'redtext' : '') +
        '">' +
        (caps
          .filter((p) => p * s < 0)
          .map(name)
          .join(' ') || '—') +
        '</span></div>',
    )
    .join('')
}
function board(animate = false) {
  let frame = editor || review?.h[cursor] || current()
  renderBoard(frame, flip, selected, hint, pref.dots, animate)
}
function render(animate = false) {
  const game = review || g,
    cfg = game.config,
    mode = review ? 'review' : editor || cfg.mode === 'custom' ? 'edit' : cfg.mode
  document.body.dataset.view = view()
  $('nav').innerHTML = Object.entries(modes)
    .map(([id, t]) => btn(id, t, '', mode === id ? 'active' : ''))
    .join('')
  grid(flip)
  board(animate)
  const n = review ? cursor : g.h.length - 1,
    f = game.h[n],
    bottom = flip ? -1 : 1
  player($('#top'), -bottom, f, game)
  player($('#bottom'), bottom, f, game)
  clocks()
  const act = (id, t, art = id) => btn(id, t, art, 'act')
  const major = (id, t, art) => btn(id, t, art, 'primary')
  let actions =
    act('undo', '悔棋') +
    act('hint', '提示') +
    act('flip', '翻转') +
    act('pause', '暂停') +
    major('new', '新对局', 'new') +
    roundMore()
  if (puzzle())
    actions =
      act('undo', '悔棋') +
      act('hint', '提示') +
      act('demo', '解法', 'play') +
      act('restart', '重试') +
      major('puzzle', '选关') +
      roundMore()
  if (g.result)
    actions =
      act('review', '复盘', 'play') +
      act('record', '棋谱', 'book') +
      act('flip', '翻转') +
      act('restart', '再来') +
      major('new', '新对局', 'new') +
      roundMore()
  if (review)
    actions =
      act('back', '上一步') +
      act('auto', autoTimer ? '停止' : '播放', autoTimer ? 'pause' : 'play') +
      act('next', '下一步') +
      act('flip', '翻转') +
      major('return', '退出') +
      roundMore()
  if (editor) {
    actions =
      act('clear', '清空', 'close') +
      act('initial', '初始', 'restart') +
      act('flip', '翻转') +
      act('erase', '移除', 'undo') +
      major('custom', '开局') +
      btn('exitEdit', '退出', 'close', 'secondary', true)
    $('#record').innerHTML =
      '<h3>选择棋子' +
      btn('side', sides(editor.s) + '先行', 'flip', 'tag') +
      '</h3><div class="palette">' +
      [5, 4, 3, 2, 1, 6, 7, -5, -4, -3, -2, -1, -6, -7]
        .map((p) =>
          btn('brush:' + p, name(p), '', (p > 0 ? 'redtext ' : '') + (brush === p ? 'chosen' : '')),
        )
        .join('') +
      '</div><small>' +
      (brush ? '点交叉点放置，再点同子移除' : '移除模式') +
      '</small>'
  } else {
    let title = review
      ? '棋局复盘'
      : puzzle()
        ? (puzzle().line.length + 1) / 2 + ' 步连将杀'
        : '对局棋谱'
    $('#record').innerHTML =
      '<h3>' +
      icon('book') +
      title +
      '<small>第 ' +
      (Math.floor(n / 2) + 1) +
      ' 回合</small></h3><div class="logrow heading"><span>回合</span><span class="redtext">红方</span><span>黑方</span></div><div id="log">' +
      logHTML(game, n) +
      '</div>'
    const log = $('#log'),
      at = log.querySelector('.chosen')
    if (at) log.scrollTop = at.offsetTop - log.clientHeight / 2
  }
  $('#actions').innerHTML = actions
  $('#mobileInfo').innerHTML =
    '<span>' +
    (puzzle() ? (puzzle().line.length + 1) / 2 + ' 步连将杀' : modes[cfg.mode] || '摆局对弈') +
    '　·　第 ' +
    (Math.floor(n / 2) + 1) +
    ' 回合</span><span>' +
    (f.text || '查看棋谱') +
    '　›</span>'
}
function roundMore() {
  return btn('more', '更多', 'more', 'secondary', true)
}
function storeHistory() {
  archive.unshift({ data: pack(g), date: Date.now() })
  archive.length = Math.min(100, archive.length)
  write('archive', archive)
}
function begin(cfg, b = start, s = 1) {
  clearTimeout(animationTimer)
  stop()
  editor = review = null
  hint = null
  selected = -1
  locked = false
  started = true
  g = create(cfg, b, s)
  flip = cfg.flip ?? cfg.human === -1
  persist()
  effect('start')
  close()
  if (g.result) finish()
  else if (puzzle())
    notice('第 ' + (cfg.id + 1) + ' 关 · ' + (puzzle().line.length + 1) / 2 + ' 步内连续将军取胜')
}
function finish() {
  stop()
  let { winner, reason } = g.result,
    cfg = g.config,
    win = winner === cfg.human
  if (cfg.mode === 'ai') {
    stats[cfg.level][winner === 0 ? 2 : win ? 0 : 1]++
    write('stats', stats)
  }
  if (puzzle() && win && !solved.includes(cfg.id)) {
    solved.push(cfg.id)
    write('solved', solved)
  }
  persist()
  storeHistory()
  if (reason === '将死') {
    resultTimer = setTimeout(() => {
      render()
      resultDialog(win, cfg, winner, reason)
    }, battle(true))
    return
  }
  render()
  resultDialog(win, cfg, winner, reason)
}
function resultDialog(win, cfg, winner, reason) {
  effect(win || cfg.mode === 'local' ? 'win' : 'loss')
  const title = winner ? (puzzle() ? (win ? '挑战成功' : '再试一次') : sides(winner) + '胜') : '和棋'
  show(
    title,
    '<p>' +
      reason +
      ' · 共 ' +
      (g.h.length - 1) +
      ' 着</p>' +
      taken(g, g.h.length - 1) +
      '<div class="list">' +
      btn('review', '复盘', 'book') +
      (puzzle() && win && cfg.id < 19
        ? btn('challenge:' + (cfg.id + 1), '下一关', 'next', 'primary')
        : btn('restart', '再来一局', 'restart', 'primary')) +
      '</div>',
  )
}
function invalid(t = '此处不能落子') {
  notice(t, 1050)
  if (pref.vibrate) navigator.vibrate?.(19)
}
function move(m) {
  if (!active() || locked) return
  tick()
  if (!active()) return
  if (!play(g, m)) return invalid()
  started = true
  stop()
  selected = -1
  hint = null
  locked = true
  const cur = current()
  if (cur.cap) effect('capture')
  if (cur.cap || cur.check) announce(cur.cap, cur.check)
  if (cur.check && !pref.voice) effect(g.result?.reason === '将死' ? 'mate' : 'check')
  else if (!cur.cap && !cur.check) effect('drop')
  if (pref.vibrate) navigator.vibrate?.(cur.cap ? 22 : 9)
  if (puzzle() && !g.result && cur.s === -1 && (!cur.check || g.h.length > puzzle().line.length))
    g.result = { winner: -1, reason: '挑战失败' }
  render(true)
  persist()
  if (g.result) {
    locked = false
    finish()
    return
  }
  if (cur.check) battle(false)
  if (cur.pending)
    notice(
      (cur.pending.side ? sides(cur.pending.side) : '双方') +
        '需走出新路线，剩余 ' +
        cur.pending.left +
        ' 着 · ' +
        cur.pending.reason,
      3500,
    )

  animationTimer = setTimeout(() => {
    locked = false
    schedule()
  }, 195)
}
function schedule() {
  clearTimeout(jobTimer)
  if (!active() || human() || locked || ai.job) return
  const f = current()
  jobTimer = setTimeout(() => {
    if (!active() || f !== current()) return
    if (follows()) return move(puzzle().line[g.h.length - 1])
    compute(g.config.level, move)
  }, f.check ? 670 : 320)
}
function compute(level, callback) {
  let f = current(),
    avoid = repeatedMoves(g.h)
  let options = { history: g.h.slice(1).map((q) => q.m), avoid }
  if (g.config.minutes)
    options.ms = Math.min(
      [70, 160, 430, 950, 2100, 4400][level],
      Math.max(30, g.config.minutes * 60000 - g.times[idx(f.s)] - 450),
    )
  ai.run(f.b, f.s, level, options, (m, fallback) => {
    if (!active() || current() !== f) return
    if (fallback) notice('计算未完成，使用备用合法着法')
    callback(m)
  })
}
function select(i) {
  selected = i
  hint = null
  board()
  if (i >= 0) effect('select')
}
function canDrag(i) {
  return allowed() && current().b[i] * current().s > 0
}
input(
  canDrag,
  (i) => {
    if (editor) {
      editor.b[i] = editor.b[i] === brush ? 0 : brush
      board()
      effect('drop')
      return
    }
    if (!allowed()) return
    if (canDrag(i)) select(i === selected ? -1 : i)
    else if (selected >= 0) move(selected * 100 + i)
  },
  (i, t) => {
    if (canDrag(i) && i !== t) move(i * 100 + t)
  },
)
function setup(mode) {
  if (mode === 'custom') {
    const issue = validate(editor.b, editor.s)
    if (issue) return invalid(issue)
    if (create({}, editor.b, editor.s).result) return invalid('此局面已经结束，请调整棋子')
  }
  draft = { mode, level: pref.level, minutes: pref.minutes, human: pref.human }
  showSetup()
}
function difficulties(level, action) {
  return choices(levels.map((t, i) => choice(action + ':' + i, t, i === level)))
}
function showSetup() {
  let { mode, level, human, minutes } = draft
  show(
    mode === 'custom' ? '摆局对弈' : modes[mode],
    (mode === 'local'
      ? '<p>同一台设备，红黑双方轮流行棋。</p>'
      : '<label>电脑难度</label>' +
        difficulties(level, 'difficulty') +
        '<label>我的执子</label>' +
        choices([1, -1, 0].map((s) => choice('color:' + s, s ? sides(s) : '随机', human === s)))) +
      '<label>每方用时</label>' +
      choices(
        [0, 3, 5, 10, 15, 30].map((t) =>
          choice('minutes:' + t, t ? t + ' 分钟' : '不限时', minutes === t),
        ),
      ) +
      primary('go', '开始对局'),
  )
}
function options() {
  let toggle = (k, t) =>
    '<label class="row">' +
    t +
    '<input type="checkbox" data-key="' +
    k +
    '" ' +
    (pref[k] ? 'checked' : '') +
    '></label>'
  let slider = (k, t) =>
    '<div class="row">' +
    t +
    '<input aria-label="' +
    t +
    '" type="range" min="0" max="100" value="' +
    pref[k] +
    '" data-key="' +
    k +
    '"></div>'
  show(
    '设置',
    '<label>棋盘主题</label>' +
      choices(
        ['经典木纹', '深色禅意', '现代极简'].map((t, i) => choice('theme:' + i, t, pref.theme === i)),
      ) +
      toggle('dots', '显示合法落点') +
      toggle('vibrate', '触觉反馈（需设备支持）') +
      toggle('music', '背景音乐') +
      choices(tracks.map((t, i) => choice('track:' + i, t, pref.track === i))) +
      slider('volume', '音乐音量') +
      toggle('fx', '游戏音效') +
      toggle('voice', '中文报音（吃、将军）') +
      btn('listen','试听「吃 · 将军」','play','secondary wide') +
      slider('sound', '音效音量') +
      '<div class="list">' +
      btn('guide', '新手教程', 'book') +
      btn('history', '对局记录', 'history') +
      '</div>' +
      '<p id="offlineStatus" role="status" class="muted">' +
      offlineStatus +
      '</p>' +
      primary('close', '完成'),
  )
}
function saveSettings() {
  write('options', pref)
  tools()
  sync(pref)
  board()
}
dialog.oninput = (e) => {
  let k = e.target.dataset.key
  if (!k) return
  pref[k] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value)
  saveSettings()
}
function menu() {
  show(
    'More 象棋',
    '<div class="list">' +
      Object.entries(modes)
        .map(([id, t]) => btn(id, t))
        .join('') +
      btn('history', '对局记录', 'history') +
      btn('guide', '新手教程', 'book') +
      btn('expand', '沉浸模式', 'expand') +
      btn('settings', '设置', 'settings') +
      btn('more', '更多操作', 'more') +
      '</div>',
  )
}
function more() {
  show(
    '更多操作',
    '<div class="list">' +
      btn('record', '对局棋谱', 'book') +
      btn('history', '对局记录', 'history') +
      (!review && !editor && !g.result
        ? btn('restart', '重新开始', 'restart') +
          btn('resign', '认输', 'flag') +
          btn('draw', '求和', 'draw') +
          btn('claim', '申请裁决', 'grid') +
          btn('review', '复盘', 'play')
        : '') +
      btn('guide', '新手教程', 'book') +
      btn('settings', '设置', 'settings') +
      btn('menu', '游戏菜单', 'menu') +
      btn('expand', '沉浸模式', 'expand') +
      '</div><p class="muted">' +
      (storageProblem ? '存储异常，当前进度可能无法保存' : '进度自动保存在当前浏览器') +
      '</p>',
  )
}
function guide() {
  show(
    '新手教程',
    '<p>红方先行，轮流走一着。点选棋子再点目标，或拖到交叉点。绿点为合法落点，红圈标记上一步终点。蓝圈为提示。</p><p>将帅不能照面，也不能送将。被将军时须应将。将死或困毙均判负。</p><table>' +
      [
        '帅将|九宫内横竖一步',
        '仕士|九宫内斜走一步',
        '相象|走田不过河，象眼不可被塞',
        '马|走日，先直后斜，不可蹩腿',
        '车|横竖直行，不能越子',
        '炮|平移同车，隔一子吃子',
        '兵卒|向前一步，过河可横行',
      ]
        .map((a) => '<tr><th>' + a.split('|')[0] + '</th><td>' + a.split('|')[1] + '</td></tr>')
        .join('') +
      '</table><small>录音剪辑 · 吃：Wei Gao、Vion Nicolas（<a href="https://creativecommons.org/licenses/by/2.0/fr/">CC BY 2.0 FR</a>） · 将军：Yue Tan（<a href="https://creativecommons.org/licenses/by-sa/3.0/us/">CC BY-SA 3.0 US</a>），来源 Wikimedia Commons</small>' +
      '<p>棋谱按己方从右到左读路数。炮二平五，表示二路炮横移到五路。</p><p>前 25 回合原则上不提和。单方循环长将判负，长捉等出现变着提示后须在两回合内打破循环。复杂联合捉子等棋例仅作辅助判断，非竞赛裁判。</p><p>残局要求在限定步数内连续将军并取胜。演示与复盘不会覆盖棋局。</p><small>iPhone 安装请使用 Safari 的「分享 → 添加到主屏幕」。首次联网加载完成后可离线使用。触觉反馈由浏览器支持情况决定。</small>' +
      primary('close', '知道了'),
  )
}
function listPuzzles() {
  show(
    '残局挑战',
    '<p>连续将军取胜 · 已通关 ' +
      solved.length +
      ' / 20</p>' +
      [1, 2, 3, 4, 5]
        .map(
          (n) =>
            '<label>' +
            n +
            ' 步杀</label>' +
            choices(
              Array.from({ length: 4 }, (_, j) => {
                let i = (n - 1) * 4 + j
                return choice(
                  'challenge:' + i,
                  pad(i + 1) + (solved.includes(i) ? ' ✓' : ''),
                  solved.includes(i),
                )
              }),
              4,
            ),
        )
        .join(''),
  )
}
function history() {
  let [w, l, d] = stats.reduce((a, v) => a.map((n, i) => n + v[i]), [0, 0, 0]),
    total = w + l + d
  show(
    '对局记录',
    '<p>人机对弈 ' +
      total +
      ' 局　胜率 ' +
      (total ? Math.round((w / total) * 100) : 0) +
      '%</p><table><tr><th>难度</th><th>胜</th><th>负</th><th>和</th></tr>' +
      stats
        .map((r, i) => '<tr><td>' + levels[i] + '</td><td>' + r.join('</td><td>') + '</td></tr>')
        .join('') +
      '</table><h4>最近棋谱</h4>' +
      (archive.length
        ? archive
            .map((a, i) => {
              let cfg = a?.data?.config,
                r = a?.data?.result
              if (!cfg || !Number.isFinite(a.date)) return ''
              return btn(
                'saved:' + i,
                new Date(a.date).toLocaleDateString('zh-CN') +
                  '　' +
                  (Object.hasOwn(modes, cfg.mode) ? modes[cfg.mode] : '摆局') +
                  '　' +
                  (r ? (r.winner ? sides(r.winner) + '胜' : '和棋') : '未完'),
                'next',
                'history',
              )
            })
            .join('')
        : '<small>完成对局后，棋谱将保存在这里。</small>') +
      primary('close', '返回'),
  )
}
function replay(game, index = 0) {
  stop()
  dialog.close()
  review = game
  editor = null
  cursor = index
  hint = null
  selected = -1
  render()
}
function step(n) {
  if (!review) return
  cursor = Math.max(0, Math.min(n, review.h.length - 1))
  if (cursor === review.h.length - 1) stop()
  render(true)
}
function auto() {
  if (autoTimer) stop()
  else {
    if (cursor === review.h.length - 1) cursor = 0
    autoTimer = setInterval(() => step(cursor + 1), 1150)
  }
  render()
}
function draw() {
  if (puzzle()) return show('残局挑战', '<p>残局需要在限定步数内将死对方，不能求和。</p>')
  if (!human()) return show('求和', '<p>请在自己的回合提出。</p>')
  if (g.h.length < 51) return show('求和', '<p>前 25 回合内不能提和。</p>')
  let i = idx(current().s)
  if (g.offers[i] >= g.offers[1 - i] + 2) return show('求和', '<p>提和次数已达限制，等待对方提和。</p>')
  g.offers[i]++
  persist()
  let accept = () => {
    g.result = { winner: 0, reason: '协议和棋' }
    finish()
  }
  if (g.config.mode === 'local') ask('是否接受和棋？', sides(current().s) + '提议和棋。', accept)
  else if (evaluate(current().b, current().s) > -40) accept()
  else show('求和', '<p>电脑拒绝和棋，请继续行棋。</p>' + primary('close', '继续对局'))
}
function action(key) {
  if (g.result && document.querySelector('.battle.mate')) return
  let [id, arg] = key.split(':'),
    n = Number(arg)
  switch (id) {
    case 'close':
      close()
      break
    case 'confirm': {
      let fn = confirmAction
      confirmAction = null
      fn?.()
      break
    }
    case 'listen':
      if (!pref.voice || !pref.fx || !pref.sound) {pref.voice=true;pref.fx=true;pref.sound ||= 55;saveSettings();options()}
      announce(true,true);break
    case 'settings':
      options()
      break
    case 'theme':
    case 'track':
      pref[id] = n
      if (id === 'track') pref.music = true
      saveSettings()
      options()
      break
    case 'music':
      pref.music = !pref.music
      saveSettings()
      notice(pref.music ? '正在播放 · ' + tracks[pref.track] : '音乐已关闭')
      break
    case 'expand':
      document.body.classList.toggle('immersive')
      if (document.fullscreenElement) document.exitFullscreen?.()
      else if (document.body.classList.contains('immersive'))
        document.documentElement.requestFullscreen?.().catch(() => {})
      close()
      break
    case 'guide':
      guide()
      break
    case 'history':
      history()
      break
    case 'menu':
      menu()
      break
    case 'more':
      more()
      break
    case 'ai':
    case 'local':
    case 'custom':
      setup(id)
      break
    case 'new':
      puzzle() ? listPuzzles() : setup(g.config.mode === 'local' ? 'local' : 'ai')
      break
    case 'level':
      if (editor || review || g.result) return
      show(
        '电脑难度',
        difficulties(g.config.level, 'setLevel') +
          '<small>可随时调整，当前对局将按最后的难度统计。</small>',
      )
      break
    case 'setLevel':
      g.config.level = pref.level = n
      saveSettings()
      persist()
      close()
      break
    case 'color':
    case 'minutes':
    case 'difficulty':
      draft[{ color: 'human', minutes: 'minutes', difficulty: 'level' }[id]] = n
      showSetup()
      break
    case 'go':
      replace(() => {
        if (draft.mode !== 'local') {
          pref.level = draft.level
          pref.human = draft.human
        }
        pref.minutes = draft.minutes
        saveSettings()
        begin(
          {
            ...draft,
            human: draft.mode === 'local' ? 1 : draft.human || (Math.random() < 0.5 ? 1 : -1),
          },
          draft.mode === 'custom' ? editor.b : start,
          draft.mode === 'custom' ? editor.s : 1,
        )
      })
      break
    case 'flip':
      flip = !flip
      if (!review && !editor) {
        g.config.flip = flip
        persist()
      }
      render()
      break
    case 'pause':
      show('对局已暂停', taken(g, g.h.length - 1) + primary('close', '继续对局'))
      persist()
      break
    case 'restart': {
      let restart = () => begin({ ...g.config }, g.h[0].b, g.h[0].s)
      if (g.result) restart()
      else ask('重新开始？', '本局进度将被重置。', restart)
      break
    }
    case 'undo':
      if (locked) break
      if (!undo(g)) return notice('暂无可悔的着法')
      stop()
      hint = null
      selected = -1
      persist()
      render()
      schedule()
      break
    case 'hint': {
      if (!allowed()) return notice('请等待对方行棋')
      let suggest = (m) => {
        hint = m
        selected = -1
        board()
        notice('建议 · ' + notation(current().b, m), 2800)
      }
      if (follows()) suggest(puzzle().line[g.h.length - 1])
      else {
        notice('正在分析…')
        compute(3, suggest)
      }
      break
    }
    case 'resign':
      ask('确认认输？', '本局将立即结束。', () => {
        g.result = { winner: g.config.mode === 'local' ? -current().s : -g.config.human, reason: '认输' }
        finish()
      })
      break
    case 'claim': {
      const v = claimMultiple(g.h)
      if (v === false)
        show(
          '申请裁决',
          '<p>第三次回到相同局面且轮到同一方时，会自动审核，包括交替路线。暂未发现符合九回合多点连续攻打的待判局面。</p>' +
            primary('close', '继续对局'),
        )
      else if (v === true) {
        persist()
        show(
          '应当变着',
          '<p>' +
            (current().pending.side ? sides(current().pending.side) : '双方') +
            '应在两回合内变着，至少走一着闲着。</p>' +
            primary('close', '继续对局'),
        )
      } else {
        g.result = v
        finish()
      }
      break
    }
    case 'draw':
      draw()
      break
    case 'record': {
      let game = review || g,
        n = review ? cursor : g.h.length - 1
      show(
        '对局棋谱',
        '<p>' +
          (game.result ? game.result.reason + ' · ' : '') +
          n +
          ' 着 · ' +
          (game.config.minutes ? game.config.minutes + ' 分钟' : '不限时') +
          '</p>' +
          taken(game, n) +
          (game.h.length > 1 ? logHTML(game, n) : '<small>尚未落子</small>'),
      )
      break
    }
    case 'jump':
      replay(review || g, n)
      break
    case 'review':
      if (g.h.length === 1 && !g.result) history()
      else replay(g)
      break
    case 'saved':
      try {
        replay(restore(archive[n].data))
      } catch {
        show('无法复盘', '<p>这条棋谱的数据已损坏。</p>')
      }
      break
    case 'return':
      review = null
      stop()
      flip = g.config.flip ?? g.config.human === -1
      close()
      break
    case 'auto':
      auto()
      break
    case 'back':
    case 'next':
      stop()
      step(cursor + (id === 'back' ? -1 : 1))
      break
    case 'puzzle':
      listPuzzles()
      break
    case 'challenge':
      replace(() => begin({ mode: 'puzzle', id: n, human: 1, level: 3 }, puzzles[n].b))
      break
    case 'demo': {
      let game = create(g.config, puzzle().b)
      for (let m of puzzle().line) play(game, m)
      replay(game)
      auto()
      break
    }
    case 'edit':
      stop()
      dialog.close()
      review = null
      selected = -1
      hint = null
      flip = false
      editor = { b: current().b.slice(), s: current().s }
      render()
      break
    case 'exitEdit':
      ask('退出摆局？', '未开始的摆局将丢失。', () => {
        editor = null
        flip = g.config.flip ?? g.config.human === -1
        close()
      })
      break
    case 'brush':
      brush = n
      render()
      break
    case 'erase':
      brush = 0
      render()
      break
    case 'side':
      editor.s *= -1
      render()
      break
    case 'initial':
    case 'clear':
      editor.b = id === 'clear' ? Array(90).fill(0) : start.slice()
      editor.s = 1
      render()
      break
  }
}
document.addEventListener('pointerdown', () => unlock(pref), true)
document.addEventListener('click', (e) => {
  const key = e.target.closest('[data-act]')?.dataset.act
  if (!key) return
  if (editor && ['ai', 'local', 'edit', 'review', 'puzzle'].includes(key)) {
    ask('离开摆局？', '尚未开始的摆局将丢失。', () => {
      editor = null
      close()
      action(key)
    })
    return
  }
  unlock(pref)
  effect('tap')
  action(key)
})
document.onfullscreenchange = () => {
  if (!document.fullscreenElement) document.body.classList.remove('immersive')
}
document.onvisibilitychange = () => {
  stamp = performance.now()
  if (document.hidden) {
    stop()
    persist()
    if (started && activeView()) show('对局已暂停', primary('close', '继续对局'))
  } else schedule()
  sync(pref)
}
function activeView() {
  return !editor && !review && !dialog.open && !g.result
}
window.onpagehide = () => {
  stop()
  persist()
}
window.onpageshow = () => {
  stamp = performance.now()
  schedule()
}
setInterval(tick, 250)
setInterval(() => {
  if (active() && started) persist()
}, 10000)
tools()
render()
schedule()
let offlineStatus = '正在准备离线资源…'
function offlineLabel(text) {
  offlineStatus = text
  const label = document.getElementById('offlineStatus')
  if (label) label.textContent = text
}
if (location.protocol === 'file:') {
  offlineLabel('单文件离线版 · 进度保存取决于浏览器支持')
} else if ('serviceWorker' in navigator) {
  const timeout = setTimeout(() => offlineLabel('尚未确认离线可用，请联网刷新后重试'), 30000)
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    if (data?.type !== 'more-xq-cache') return
    clearTimeout(timeout)
    offlineLabel(data.ready ? '离线就绪 · 现在可以断网对弈' : '资源不完整，请联网刷新')
  })
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => reg.active.postMessage('check-more-xq'))
    .catch(() => {
      clearTimeout(timeout)
      offlineLabel('离线缓存未能启用，请联网重试')
    })
} else offlineLabel('当前浏览器不支持离线缓存')
