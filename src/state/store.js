import { reactive, toRaw } from 'vue'
import { GAMES, playersReady } from '../games/registry.js'
import { AI } from '../games/ai.js'
import { connect, send, disconnect, wsStatus } from '../net/client.js'
import { play } from '../sound.js'

export { wsStatus }
export const app = reactive({ view: 'lobby', pending: false, selected: 'xiangqi' })
const blank = () => ({
  gameKey:'', mode:null, options:{}, level:'normal', state:null, seat:0,
  code:'', revision:0, seats:[], votes:[],
})
export const session = reactive(blank())
export const ui = reactive({
  selected:-1, targets:[], lastLocalStates:[], toasts:[], promoFor:null, aiThinking:false,
})

let toastSeq = 0
export function toast(text, kind = 'info') {
  const id = ++toastSeq
  ui.toasts.push({ id, text, kind })
  if (ui.toasts.length > 3) ui.toasts.shift()
  setTimeout(() => { ui.toasts = ui.toasts.filter(t => t.id !== id) }, 3000)
}
export const game = () => GAMES[session.gameKey]
export const engine = () => game()?.engine
export const myPlayerLabel = () => game()?.players[session.seat - 1] ?? ''
export const ready = () => session.mode !== 'online' ||
  (wsStatus.value === 'on' && playersReady(session.seats, session.state))
export const canRematch = () => ready() && session.seats.every(Boolean)

export function isMyTurn() {
  const st = session.state
  return !!st && !st.over && !ui.aiThinking && ready() &&
    (session.mode === 'local' || st.turn === session.seat)
}

function resetSelection() {
  ui.selected = -1
  ui.targets = []
  ui.promoFor = null
}
function setState(state, silent = false) {
  session.state = state
  resetSelection()
  if (silent) return
  if (state.over) play(!state.winner ? 'move' : session.mode === 'local' || state.winner === session.seat ? 'win' : 'lose')
  else if (state.statusText === '将军') play('check')
  else if (state.lastCaptures?.length) play('capture')
  else if (state.lastMove != null) play(['go','gomoku'].includes(session.gameKey) ? 'stone' : 'move')
}

let aiTimer, worker
function stopAI() {
  clearTimeout(aiTimer)
  worker?.terminate()
  worker = null
  ui.aiThinking = false
}

function scheduleAI() {
  const {gameKey:key, state, level} = session
  if (session.mode !== 'ai' || state.over || state.turn === session.seat) return
  ui.aiThinking = true
  aiTimer = setTimeout(() => {
    if (state !== session.state) return
    const finish = action => {
      if (state !== session.state) return
      ui.aiThinking = false
      if (action) applyLocal(action)
    }
    // 某些内嵌 WebView 禁用 Worker，回退到同一套本地算法。
    const fallback = () => {
      worker?.terminate()
      worker = null
      if (state === session.state) finish(AI[key].pickMove(toRaw(state),level))
    }
    try {
      worker ??= new Worker(new URL('../games/worker.js',import.meta.url),{type:'module'})
      worker.onmessage = e => finish(e.data)
      worker.onerror = fallback
      worker.postMessage({key,state:toRaw(state),level})
    } catch { fallback() }
  }, key === 'flight' ? 650 : 330)
}

function begin(gameKey, options, mode) {
  stopAI()
  disconnect()
  app.pending = false
  Object.assign(session,blank(),{gameKey, options, mode, level:options.level ?? 'normal', seat:mode === 'ai'?1:0})
  setState(engine().createState(options), true)
  ui.lastLocalStates = []
  app.selected = gameKey
  app.view = 'game'
}
export const startLocal = (key,opts={}) => begin(key,opts,'local')
export const startAI = (key,opts={}) => begin(key,opts,'ai')

function applyLocal(action) {
  const st = session.state
  const r = engine().applyAction(toRaw(st), action)
  if (!r.ok) return toast(r.error,'error')
  // 仅保存玩家决策前的局面，撤销选机时恢复原点数。
  if (session.mode === 'local' || session.seat === st.turn) {
    ui.lastLocalStates.push(st)
    if (ui.lastLocalStates.length > 200) ui.lastLocalStates.shift()
  }
  setState(r.state)
  scheduleAI()
}

export function undoLocal() {
  if (session.mode === 'online' || !ui.lastLocalStates.length) return
  stopAI()
  setState(ui.lastLocalStates.pop(), true)
  toast('已悔棋')
}

export function sendAction(action) {
  if (!session.state || session.state.over) return
  if (session.mode === 'online') {
    if (ready() && (isMyTurn() || action.resign)) send({type:'action', action, revision:session.revision})
  } else if (isMyTurn()) applyLocal(action)
}
export function rematch() {
  if (session.mode === 'online') {
    if (canRematch()) send({type:'rematch',revision:session.revision})
  } else begin(session.gameKey,session.options,session.mode)
}

const storageKey = 'chess_room:' + location.pathname
function save(info) {
  try {
    if (info) sessionStorage.setItem(storageKey,JSON.stringify(info))
    else sessionStorage.removeItem(storageKey)
  } catch { /* 隐私模式仍支持当前页面断线恢复 */ }
}
export function leaveToLobby(keepSeat = false) {
  stopAI()
  if (session.mode === 'online' && keepSeat !== true) {
    send({type:'leave'})
    save(null)
  }
  disconnect()
  app.pending = false
  ui.toasts = []
  app.view = 'lobby'
  Object.assign(session, blank())
  resetSelection()
  ui.lastLocalStates = []
  document.title = '棋阁 · 对弈大厅'
}

function receive(m) {
  if (m.type === 'error') return toast(m.message,'error')
  if (m.type === 'init') {
    const {seat,code,secret,gameKey,options} = m
    save({seat,code,secret})
    Object.assign(session,{seat,code,gameKey,options,mode:'online'})
    ui.lastLocalStates = []
    app.selected = gameKey
    app.pending = false
    app.view = 'game'
    if (m.resumed) toast('已恢复对局')
  }
  if (m.seats) session.seats = m.seats
  if (m.votes) session.votes = m.votes
  if (m.state) {
    session.revision = m.revision
    setState(m.state,m.type === 'init' || m.reset)
    if (m.reset) toast('新对局开始')
  }
}
function requestRoom(request) {
  if (app.pending) return
  app.pending = true
  connect(request,receive,(message,keepSeat) => {
    if (!keepSeat) save(null)
    leaveToLobby(true)
    toast(message,'error')
  })
}
export const createRoom = (game,options={}) => requestRoom({type:'create',game,options})
export function joinRoom(code) {
  const clean = code.trim().toUpperCase()
  if (!/^[A-Z0-9]{4}$/.test(clean)) return toast('请输入 4 位房间码','error')
  requestRoom({type:'join',code:clean})
}
export function restoreRoom() {
  const url = new URL(location.href)
  const code = url.searchParams.get('room')?.toUpperCase()
  let saved
  try { saved = JSON.parse(sessionStorage.getItem(storageKey)) } catch {}
  if (code) {
    url.searchParams.delete('room')
    try { history.replaceState(history.state,'',url) } catch {}
    if (code !== saved?.code) return joinRoom(code)
  }
  if (saved?.secret) requestRoom({...saved,type:'join'})
}
