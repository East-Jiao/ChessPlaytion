// 全局对局状态：本地模式引擎直跑；联机模式所有 action 发给服务器，由服务器广播权威状态
import { reactive } from 'vue'
import { GAMES } from '../games/registry.js'
import { AI } from '../games/ai.js'
import { connect, send, on, wsStatus } from '../net/client.js'
import { play } from '../sound.js'

export const app = reactive({ view: 'lobby' })

export const session = reactive({
  gameKey: '',
  mode: null, // 'local' | 'ai' | 'online'
  options: {},
  level: 'normal', // AI 难度：easy / normal / hard / master
  state: null,
  seat: 0, // 联机：1/2；本地：0
  code: '',
  secret: '',
  opponentOnline: false,
  reconnectInfo: null,
})

export const ui = reactive({
  selected: -1,
  targets: [],
  lastLocalStates: [], // 本地/AI 模式悔棋栈
  toasts: [],
  promoFor: null, // 待升变的走法 { from, to }
  aiThinking: false,
})

let toastSeq = 1
export function toast(text, kind = 'info') {
  const id = toastSeq++
  ui.toasts.push({ id, text, kind })
  setTimeout(() => {
    const i = ui.toasts.findIndex(t => t.id === id)
    if (i >= 0) ui.toasts.splice(i, 1)
  }, 3200)
}

export const game = () => GAMES[session.gameKey]
export const engine = () => GAMES[session.gameKey]?.engine

export function isMyTurn() {
  if (!session.state) return false
  if (session.mode === 'ai' && ui.aiThinking) return false
  if (session.mode === 'local') return true
  if (session.mode === 'ai') return session.state.turn === session.seat
  return engine().serverTurn(session.state) === session.seat
}

export function myPlayerLabel() {
  if (session.mode === 'local') return game().players[0]
  return game().players[session.seat - 1] ?? '—'
}

// ── 本地 / AI 对战 ──
function beginLocalGame(gameKey, options) {
  session.gameKey = gameKey
  session.options = options
  session.state = GAMES[gameKey].engine.createState(options)
  session.code = ''
  ui.selected = -1
  ui.targets = []
  ui.lastLocalStates = []
  ui.aiThinking = false
  app.view = 'game'
}

export function startLocal(gameKey, options = {}) {
  session.mode = 'local'
  session.seat = 0
  beginLocalGame(gameKey, options)
}

export function startAI(gameKey, options = {}) {
  session.mode = 'ai'
  session.level = options.level ?? 'normal'
  beginLocalGame(gameKey, options)
  session.seat = 1 // 玩家执先手，AI 执后手
}

let aiTimer = 0

function scheduleAI() {
  clearTimeout(aiTimer)
  ui.aiThinking = true
  aiTimer = setTimeout(() => {
    ui.aiThinking = false
    if (session.mode !== 'ai' || !session.state || session.state.over) return
    const action = AI[session.gameKey]?.pickMove(session.state, session.level)
    if (!action) return
    const r = engine().applyAction(session.state, action)
    if (!r.ok) return
    ui.lastLocalStates.push(session.state)
    setState(r.state)
    // 多人棋（如跳棋 3/4/6 人）：下一个行动者仍是 AI 时继续连锁行动
    if (session.mode === 'ai' && !r.state.over && r.state.turn !== session.seat) scheduleAI()
  }, 550 + Math.random() * 550)
}

export function applyLocal(action) {
  if (ui.aiThinking) return false
  const r = engine().applyAction(session.state, action)
  if (!r.ok) { toast(r.error, 'error'); return false }
  ui.lastLocalStates.push(session.state)
  setState(r.state)
  // AI 模式：下一个行动者是 AI 时自动应答
  if (session.mode === 'ai' && !r.state.over && r.state.turn !== session.seat) scheduleAI()
  return true
}

export function undoLocal() {
  if (!ui.lastLocalStates.length) return
  clearTimeout(aiTimer)
  ui.aiThinking = false
  session.state = ui.lastLocalStates.pop()
  // AI 模式：连撤所有 AI 应手，回到玩家行棋
  while (session.mode === 'ai' && ui.lastLocalStates.length && session.state.turn !== session.seat) {
    session.state = ui.lastLocalStates.pop()
  }
  ui.selected = -1
  ui.targets = []
  toast('已悔棋')
}

// ── 联机 ──
export function createRoom(gameKey, options = {}) {
  session.gameKey = gameKey
  session.mode = 'online'
  session.options = options
  session.seat = 0
  session.state = null
  connect()
  send({ type: 'create', game: gameKey, options })
}

export function joinRoom(code) {
  const clean = String(code || '').trim().toUpperCase()
  if (!clean) { toast('请输入房间码', 'error'); return }
  session.gameKey = '' // 等服务器 init 告知
  session.mode = 'online'
  session.seat = 0
  session.state = null
  connect()
  send({ type: 'join', code: clean })
}

export function sendAction(action) {
  if (session.mode !== 'online') { applyLocal(action); return }
  send({ type: 'action', action, secret: session.secret })
}

export function rematch() {
  if (session.mode === 'local' || session.mode === 'ai') {
    clearTimeout(aiTimer)
    ui.aiThinking = false
    session.state = engine().createState(session.options)
    ui.lastLocalStates = []
    ui.selected = -1
    ui.targets = []
    toast('新对局开始')
  } else {
    send({ type: 'rematch' })
  }
}

export function leaveToLobby() {
  if (session.mode === 'online') {
    send({ type: 'leave' })
    sessionStorage.removeItem('chess_room')
  }
  app.view = 'lobby'
  session.gameKey = ''
  session.mode = null
  session.state = null
  session.code = ''
  session.seat = 0
  ui.selected = -1
  ui.targets = []
  ui.lastLocalStates = []
}

function setState(state, { silentError = false } = {}) {
  const prev = session.state
  session.state = state
  ui.selected = -1
  ui.targets = []
  ui.promoFor = null
  if (!prev) return
  // 音效：行棋/吃子/终局
  const justEnded = !prev.over && state.over
  if (justEnded) {
    play(state.winner === 0 ? 'move' : (session.mode === 'local' ? 'win' : state.winner === session.seat ? 'win' : 'lose'))
    if (state.resultText) toast(state.resultText, 'win')
    return
  }
  if (state.statusText === '将军' || state.statusText === '绝杀' || state.statusText === '将死') play('check')
  else if (state.lastCaptures?.length) play('capture')
  else if (state.lastMove != null || state.lastMove) play(session.gameKey === 'go' || session.gameKey === 'gomoku' ? 'stone' : 'move')
  void silentError
}

// ── 网络事件绑定 ──
on('_open', () => {
  const saved = session.reconnectInfo ?? JSON.parse(sessionStorage.getItem('chess_room') || 'null')
  if (session.mode === 'online') {
    // 断线自动重连：携带房间信息恢复身份
    if (saved?.code && saved.secret && saved.code === session.code) {
      send({ type: 'join', code: saved.code, seat: saved.seat, secret: saved.secret })
    }
    return
  }
  // 页面刷新后（全新会话）自动回到进行中的对局
  if (saved?.code && saved.secret) {
    send({ type: 'join', code: saved.code, seat: saved.seat, secret: saved.secret })
  }
})

on('_close', () => {
  if (session.mode === 'online') toast('连接断开，正在重连…', 'error')
})

on('init', m => {
  session.seat = m.seat
  session.secret = m.secret
  session.code = m.code
  session.gameKey = m.gameKey
  session.mode = 'online'
  session.options = m.options ?? {}
  session.state = m.state
  session.opponentOnline = m.opponentOnline
  ui.selected = -1
  ui.targets = []
  ui.lastLocalStates = []
  app.view = 'game'
  // 每个标签页独立（sessionStorage）：双开同浏览器互不干扰，刷新后仍可恢复身份
  sessionStorage.setItem('chess_room', JSON.stringify({ code: m.code, seat: m.seat, secret: m.secret }))
  toast(m.resumed ? '已恢复对局' : `房间已创建：${m.code}（${game().name}）`)
})

on('state', m => {
  const prev = session.state
  session.state = m.state
  session.opponentOnline = m.opponentOnline
  ui.selected = -1
  ui.targets = []
  ui.promoFor = null
  if (m.state.statusText === '将军' || m.state.statusText === '绝杀') play('check')
  else if (m.state.lastCaptures?.length) play('capture')
  else if (m.state.lastMove != null) play(session.gameKey === 'go' || session.gameKey === 'gomoku' ? 'stone' : 'move')
  if (prev && !prev.over && m.state.over) {
    play(m.state.winner === 0 ? 'move' : m.state.winner === session.seat ? 'win' : 'lose')
    if (m.state.resultText) toast(m.state.resultText, 'win')
  }
})

on('rematch', () => {
  toast('新对局开始')
})

on('opponent-online', m => {
  session.opponentOnline = m.online
  toast(m.online ? '对手已上线' : '对手暂时离线')
})

on('toast', m => toast(m.text))

on('error', m => toast(m.message, 'error'))

export { wsStatus, connect }

// 调试/自动化测试句柄
if (typeof window !== 'undefined') {
  window.__chess = { session, ui, app, GAMES, toast }
}
