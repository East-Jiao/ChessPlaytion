// 中国象棋引擎。棋子 'rK'/'bC' 等；idx = y*9+x，y=0 顶部（黑方底线），y=9 底部（红方）。
// 玩家 1 = 红（先行），2 = 黑。
// 记谱采用标准中文纵线记法（红用中文数字、黑用阿拉伯数字，前/后消歧）。

export const W = 9, H = 10
export const CELLS = W * H

const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
const CHAR = {
  r: { K: '帥', A: '仕', B: '相', N: '馬', R: '車', C: '炮', P: '兵' },
  b: { K: '將', A: '士', B: '象', N: '馬', R: '車', C: '砲', P: '卒' },
}

export function pieceChar(p) { return CHAR[p[0]][p[1]] }

const inB = (x, y) => x >= 0 && x < W && y >= 0 && y < H
const inPalace = (side, x, y) => x >= 3 && x <= 5 && (side === 'r' ? y >= 7 : y <= 2)
const other = p => (p === 1 ? 2 : 1)
const sideOf = p => (p === 1 ? 'r' : 'b')
const playerOf = s => (s === 'r' ? 1 : 2)
const fwd = s => (s === 'r' ? -1 : 1)
/** 是否已过河（进入对方半场） */
const crossed = (s, y) => (s === 'r' ? y <= 4 : y >= 5)

export function createState() {
  const board = new Array(CELLS).fill(null)
  const put = (x, y, p) => { board[y * W + x] = p }
  const back = ['R', 'N', 'B', 'A', 'K', 'A', 'B', 'N', 'R']
  for (let x = 0; x < 9; x++) { put(x, 0, 'b' + back[x]); put(x, 9, 'r' + back[x]) }
  put(1, 2, 'bC'); put(7, 2, 'bC'); put(1, 7, 'rC'); put(7, 7, 'rC')
  for (const x of [0, 2, 4, 6, 8]) { put(x, 3, 'bP'); put(x, 6, 'rP') }
  return {
    board,
    turn: 1,
    moves: [], // 中文记谱
    captured: { 1: [], 2: [] },
    lastMove: null,
    over: false,
    winner: 0,
    resultText: '',
    statusText: '',
  }
}

function kingIdx(board, side) {
  const k = side + 'K'
  for (let i = 0; i < CELLS; i++) if (board[i] === k) return i
  return -1
}

/** 将帅是否正面相对（中间无子） */
function kingsFacing(board) {
  const rk = kingIdx(board, 'r'), bk = kingIdx(board, 'b')
  if (rk < 0 || bk < 0) return false
  const rx = rk % W, bx = bk % W
  if (rx !== bx) return false
  const from = Math.min(rk, bk), to = Math.max(rk, bk)
  for (let i = from + W; i < to; i += W) if (board[i]) return false
  return true
}

/** (x,y) 是否被 by 方攻击（用于将军检测） */
function attacked(board, x, y, by) {
  const s = by === 1 ? 'r' : 'b'
  const at = (ax, ay) => (inB(ax, ay) ? board[ay * W + ax] : undefined)
  // 车 / 将帅照面（将吃将）
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let ax = x + dx, ay = y + dy
    while (inB(ax, ay)) {
      const p = at(ax, ay)
      if (p) {
        if (p === s + 'R') return true
        if (p === s + 'K' && dx === 0) return true // 将帅照面视为被攻击
        break
      }
      ax += dx; ay += dy
    }
  }
  // 炮（隔一子）
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let ax = x + dx, ay = y + dy, screen = 0
    while (inB(ax, ay)) {
      const p = at(ax, ay)
      if (p) {
        if (screen === 0) screen = 1
        else { if (p === s + 'C') return true; break }
      }
      ax += dx; ay += dy
    }
  }
  // 马（注意蹩腿位置在攻击者一侧）
  for (const [dx, dy] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
    const ax = x + dx, ay = y + dy
    if (!inB(ax, ay) || at(ax, ay) !== s + 'N') continue
    // 马腿：相对攻击者马的位置；马在 (ax,ay)，攻击 (x,y) 的方向分量为 (sign(dx*|dy|?), ...)
    // 马从 (ax,ay) 走到 (x,y)：若 |x-ax|=2 → 腿在 (ax ± 1, ay)；若 |y-ay|=2 → 腿在 (ax, ay ± 1)
    const bx2 = Math.abs(x - ax) === 2 ? ax + Math.sign(x - ax) : ax
    const by2 = Math.abs(y - ay) === 2 ? ay + Math.sign(y - ay) : ay
    if (!at(bx2, by2)) return true
  }
  // 兵/卒
  const f = fwd(s)
  // 对方兵向前一步到达 (x,y)：兵位于 (x, y - f)；已过河的兵横向攻击：位于 (x±1, y)
  if (at(x, y - f) === s + 'P') return true
  if (at(x - 1, y) === s + 'P' && crossed(s, y)) return true
  if (at(x + 1, y) === s + 'P' && crossed(s, y)) return true
  // 仕/相/帥 不参与攻击远程格（活动范围有限），王对其的攻击只可能是邻格，已被车/照面覆盖邻格直线，
  // 但仕相斜吃也可能攻击到九宫格附近——完整实现：
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const ax = x + dx, ay = y + dy
    if (at(ax, ay) === s + 'A' && inPalace(s, ax, ay) && inPalace(s, x, y)) return true
    const ex = ax + dx, ey = ay + dy // 相/象攻击位于 (x±2, y±2)，象眼在 (x±1, y±1)
    if (at(ex, ey) === s + 'B') {
      if (!at(ax, ay) && inPalaceLike(s, ex, ey)) return true
    }
  }
  return false
}
function inPalaceLike(s, x, y) { return s === 'r' ? y >= 5 : y <= 4 }

/** 伪合法走法（不检查送将） */
function pseudoMoves(state, i) {
  const board = state.board
  const p = board[i]
  if (!p) return []
  const s = p[0], t = p[1]
  const x = i % W, y = (i / W) | 0
  const out = []
  const tryPush = (tx, ty) => {
    if (!inB(tx, ty)) return
    const q = board[ty * W + tx]
    if (q && q[0] === s) return
    out.push({ from: i, to: ty * W + tx, capture: !!q })
  }
  const slide = dirs => {
    for (const [dx, dy] of dirs) {
      let ax = x + dx, ay = y + dy
      while (inB(ax, ay)) {
        const q = board[ay * W + ax]
        if (!q) out.push({ from: i, to: ay * W + ax, capture: false })
        else { if (q[0] !== s) out.push({ from: i, to: ay * W + ax, capture: true }); break }
        ax += dx; ay += dy
      }
    }
  }
  if (t === 'K') {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const tx = x + dx, ty = y + dy
      if (inPalace(s, tx, ty)) tryPush(tx, ty)
    }
  } else if (t === 'A') {
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const tx = x + dx, ty = y + dy
      if (inPalace(s, tx, ty)) tryPush(tx, ty)
    }
  } else if (t === 'B') {
    for (const [dx, dy] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
      const tx = x + dx, ty = y + dy
      if (!inB(tx, ty) || !inPalaceLike(s, tx, ty)) continue
      if (board[(y + dy / 2) * W + (x + dx / 2)]) continue // 塞象眼
      tryPush(tx, ty)
    }
  } else if (t === 'N') {
    for (const [dx, dy] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
      const tx = x + dx, ty = y + dy
      if (!inB(tx, ty)) continue
      const legX = Math.abs(dx) === 2 ? x + dx / 2 : x
      const legY = Math.abs(dy) === 2 ? y + dy / 2 : y
      if (board[legY * W + legX]) continue // 蹩马腿
      tryPush(tx, ty)
    }
  } else if (t === 'R') {
    slide([[1, 0], [-1, 0], [0, 1], [0, -1]])
  } else if (t === 'C') {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let ax = x + dx, ay = y + dy, screen = false
      while (inB(ax, ay)) {
        const q = board[ay * W + ax]
        if (!screen) {
          if (!q) out.push({ from: i, to: ay * W + ax, capture: false })
          else screen = true
        } else if (q) {
          if (q[0] !== s) out.push({ from: i, to: ay * W + ax, capture: true })
          break
        }
        ax += dx; ay += dy
      }
    }
  } else if (t === 'P') {
    const f = fwd(s)
    tryPush(x, y + f)
    if (crossed(s, y)) { tryPush(x - 1, y); tryPush(x + 1, y) }
  }
  return out
}

function legalAfter(state, move, player) {
  const s = sideOf(player)
  const board = state.board.slice()
  board[move.to] = board[move.from]
  board[move.from] = null
  const k = kingIdx(board, s)
  if (k < 0) return false
  if (kingsFacing(board)) return false
  if (attacked(board, k % W, (k / W) | 0, other(player))) return false
  return true
}

export function allLegalMoves(state, player = state.turn) {
  const s = sideOf(player)
  const out = []
  for (let i = 0; i < CELLS; i++) {
    const p = state.board[i]
    if (!p || p[0] !== s) continue
    for (const m of pseudoMoves(state, i)) {
      if (legalAfter(state, m, player)) out.push(m)
    }
  }
  return out
}

export function legalMovesFrom(state, from) {
  const p = state.board[from]
  if (!p || state.over || playerOf(p[0]) !== state.turn) return []
  const player = playerOf(p[0])
  return pseudoMoves(state, from).filter(m => legalAfter(state, m, player))
}

export function serverTurn(state) { return state.turn }

export { inCheck as checked }
function inCheck(state, player) {
  const s = sideOf(player)
  const k = kingIdx(state.board, s)
  if (k < 0) return false
  return attacked(state.board, k % W, (k / W) | 0, other(player))
}

export function givesCheck(state, move) {
  const board = state.board.slice()
  board[move.to] = board[move.from]
  board[move.from] = null
  return inCheck({ board }, other(state.turn))
}

/** 中文纵线记谱 */
function notation(state, move) {
  const board = state.board
  const p = board[move.from]
  const s = p[0], t = p[1]
  const x = move.from % W, y = (move.from / W) | 0
  const tx = move.to % W, ty = (move.to / W) | 0
  const fileNum = fx => (s === 'r' ? CN[8 - fx] : String(fx + 1))
  const num = n => (s === 'r' ? CN[n - 1] : String(n))
  const dirWord = ty === y ? '平' : (ty - y) * fwd(s) > 0 ? '进' : '退'

  // 同列同种棋子 → 前/后（/中）消歧
  const sameFile = []
  for (let i = 0; i < CELLS; i++) {
    const q = board[i]
    if (q && q[0] === s && q[1] === t && i % W === x) sameFile.push(i)
  }
  let prefix = ''
  if (sameFile.length > 1 && t !== 'K') {
    const sorted = [...sameFile].sort((a, b) => (s === 'r' ? a - b : b - a)) // 靠近对方的在前
    const pos = sorted.indexOf(move.from)
    const labels = sorted.length === 2 ? ['前', '后']
      : sorted.length === 3 ? ['前', '中', '后']
      : sorted.map((_, k) => (k === 0 ? '前' : k === sorted.length - 1 ? '后' : num(k + 1)))
    prefix = labels[pos]
  }

  const head = prefix ? prefix + pieceChar(p) : pieceChar(p) + fileNum(x)
  let tail
  if (t === 'N' || t === 'B' || t === 'A') {
    tail = dirWord + fileNum(tx) // 斜行棋子进退 + 目标纵线
  } else if (ty === y) {
    tail = '平' + fileNum(tx)
  } else {
    tail = dirWord + num(Math.abs(ty - y))
  }
  return head + tail
}

export function applyAction(state, action) {
  if (action.resign) {
    if (state.over) return { ok: false, error: '对局已结束' }
    const loser = state.turn
    return { ok: true, state: { ...state, over: true, winner: loser === 1 ? 2 : 1, resultText: `${loser === 1 ? '红' : '黑'}方认输`, statusText: '' } }
  }
  if (state.over) return { ok: false, error: '对局已结束' }

  const { from, to } = action
  if (!Number.isInteger(from) || !Number.isInteger(to)) return { ok: false, error: '坐标无效' }
  if (!(from >= 0 && from < CELLS) || !(to >= 0 && to < CELLS)) return { ok: false, error: '坐标越界' }
  const p = state.board[from]
  if (!p) return { ok: false, error: '起点没有棋子' }
  const player = state.turn
  if (playerOf(p[0]) !== player) return { ok: false, error: '不能移动对方的棋子' }
  const legal = pseudoMoves(state, from).find(m => m.to === to)
  if (!legal) return { ok: false, error: '该棋子无法走到此格' }
  if (!legalAfter(state, legal, player)) return { ok: false, error: '走后会被将军/对将，不能走' }

  const text = notation(state, legal)
  const board = state.board.slice()
  const capturedPiece = board[to]
  board[to] = p
  board[from] = null
  const captured = { ...state.captured }
  if (capturedPiece) captured[player] = [...captured[player], capturedPiece]

  const nextTurn = other(player)
  const replyMoves = allLegalMoves({ board, turn: nextTurn }, nextTurn)
  const checked = inCheck({ board }, nextTurn)
  const moves = [...state.moves, text + (checked ? (replyMoves.length === 0 ? '（杀）' : '（将）') : '')]

  let next = {
    ...state,
    board,
    captured,
    moves,
    turn: nextTurn,
    lastMove: { from, to },
    lastCaptures: capturedPiece ? [to] : [],
    statusText: checked ? (replyMoves.length === 0 ? '绝杀' : '将军') : '',
  }
  if (replyMoves.length === 0) {
    if (checked) next = { ...next, over: true, winner: player, resultText: `${player === 1 ? '红' : '黑'}方将死对方，获胜`, statusText: '绝杀' }
    else next = { ...next, over: true, winner: player, resultText: `${nextTurn === 1 ? '红' : '黑'}方困毙（无子可动判负）`, statusText: '' }
  }
  return { ok: true, state: next }
}
