import { reactive, toRaw } from 'vue'
import { GAMES } from '../games/registry.js'
import { AI } from '../games/ai.js'
import { packs, initial, step, suggestion } from '../puzzles/index.js'
import { unpack } from '../puzzles/position.js'
import { markCleared } from './progress.js'
import { play } from '../sound.js'

export const app = reactive({ view: 'lobby', selected: 'xiangqi' })
const blank = () => ({
  gameKey:'', mode:null, options:{}, level:'normal', state:null, seat:0,
  index:0,
})
export const session = reactive(blank())
export const ui = reactive({
  selected:-1, targets:[], lastLocalStates:[], toasts:[], promoFor:null, aiThinking:false, hint:null, feedback:'',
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
export const currentPuzzle = () => packs[session.gameKey]?.[session.index]

export function isMyTurn() {
  const st = session.state
  return !!st && !st.over && !ui.aiThinking && st.turn === session.seat
}

function resetSelection() {
  ui.selected = -1
  ui.targets = []
  ui.promoFor = null
  ui.hint = null
  ui.feedback = ''
}
function setState(state, silent = false) {
  session.state = state
  resetSelection()
  if (silent) return
  if (state.over) play(!state.winner ? 'move' : state.winner === session.seat ? 'win' : 'lose')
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

function begin(gameKey, options, mode, index=0) {
  stopAI()
  Object.assign(session,blank(),{gameKey,options,mode,index,level:options.level ?? 'normal',seat:1})
  const state = mode==='puzzle' ? initial(gameKey,index) : engine().createState(options)
  setState(state,true)
  ui.lastLocalStates = []
  ui.toasts = []
  app.selected = gameKey
  app.view = 'game'
  window.scrollTo(0,0)
}

export const startAI = (key,opts={}) => begin(key,opts,'ai')
export const startPuzzle = index => begin(app.selected,{},'puzzle',index)

function applyLocal(action) {
  const {state,gameKey,index,mode}=session
  const r = mode==='puzzle'
    ? step(gameKey,index,toRaw(state),action)
    : engine().applyAction(toRaw(state),action)
  if (!r.ok) {
    resetSelection()
    if (mode==='puzzle') ui.feedback = r.error
    else toast(r.error,'error')
    return
  }
  if (state.turn===session.seat) {
    ui.lastLocalStates.push(state)
    if (ui.lastLocalStates.length>200) ui.lastLocalStates.shift()
  }
  setState(r.state)
  if (mode!=='puzzle') return scheduleAI()
  if (r.state.over) {
    markCleared(gameKey,index)
  } else if (r.state.turn===2) {
    ui.aiThinking=true
    const current=session.state
    aiTimer=setTimeout(()=>{
      if (session.state!==current) return
      ui.aiThinking=false
      applyLocal(unpack(current.paths[0][0]))
    },520)
  }
}

export function requestHint() {
  if (session.mode!=='puzzle' || !isMyTurn()) return
  resetSelection()
  ui.hint=suggestion(session.gameKey,toRaw(session.state))
}

export function undoLocal() {
  if (!ui.lastLocalStates.length) return
  stopAI()
  setState(ui.lastLocalStates.pop(),true)
  if (session.mode!=='puzzle') toast('已悔棋')
}

export function sendAction(action) {
  if (isMyTurn()) applyLocal(action)
}

export function rematch() {
  begin(session.gameKey,session.options,session.mode,session.index)
}

function exit(view) {
  stopAI()
  ui.toasts = []
  app.view = view
  Object.assign(session, blank())
  resetSelection()
  ui.lastLocalStates = []
  document.title = view==='levels' ? '棋阁 · 残局闯关' : '棋阁 · 对弈大厅'
  window.scrollTo(0,0)
}
export const showLevels = () => exit('levels')
export const leaveToLobby = () => exit('lobby')
