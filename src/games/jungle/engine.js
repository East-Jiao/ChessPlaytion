// 斗兽棋引擎（7×9）。idx = y*7 + x，(0,0) 左上。玩家 1 = 蓝方（下方，先行），2 = 红方（上方）。
// 棋子 'b7' = 蓝狮（b=蓝 r=红，数字为战力：8象 7狮 6虎 5豹 4狼 3狗 2猫 1鼠）。
// 规则：纵横一步；鼠可入水、岸上鼠可吃象、水中鼠只与水中鼠互吃；狮虎可直线跳河（被河中鼠阻挡）；
//       敌方棋子在我方陷阱中战力归零；进入对方兽穴获胜；无子可动判负；50 步无进展判和。

export const W = 7, H = 9
export const CELLS = W * H

export const RANK_NAME = { 8: '象', 7: '狮', 6: '虎', 5: '豹', 4: '狼', 3: '狗', 2: '猫', 1: '鼠' }
const SIDE_OF = { b: 1, r: 2 }
const LETTER = 'ABCDEFG'
export function coordName(i) {
  const x = i % W, y = (i / W) | 0
  return `${LETTER[x]}${H - y}`
}

// ── 地形 ──
export const DENS = { 2: 3, 1: 3 * W + 8 }           // 红穴 (3,0)、蓝穴 (3,8)
const TRAPS = {
  2: new Set([2, 4, 3 * W + 1].map(i => i)),          // (2,0) (4,0) (3,1)
  1: new Set([8 * W + 2, 8 * W + 4, 7 * W + 3]),      // (2,8) (4,8) (3,7)
}
const RIVER = new Set()
for (const y of [3, 4, 5]) for (const x of [1, 2, 4, 5]) RIVER.add(y * W + x)
export const isRiver = i => RIVER.has(i)
export const trapOwner = i => (TRAPS[2].has(i) ? 2 : TRAPS[1].has(i) ? 1 : 0)

export function pieceChar(p) { return (p[0] === 'b' ? '' : '') + RANK_NAME[+p[1]] }

export function createState() {
  const board = new Array(CELLS).fill(null)
  // 红方（上方，玩家 2）：狮(1,0) 虎(5,0)；狗(1,1) 猫(5,1)；鼠(0,2) 豹(2,2) 狼(4,2) 象(6,2)
  const put = (x, y, p) => { board[y * W + x] = p }
  put(1, 0, 'r7'); put(5, 0, 'r6')
  put(1, 1, 'r3'); put(5, 1, 'r2')
  put(0, 2, 'r1'); put(2, 2, 'r5'); put(4, 2, 'r4'); put(6, 2, 'r8')
  // 蓝方（下方，玩家 1）：中心对称布置
  put(5, 8, 'b7'); put(1, 8, 'b6')
  put(5, 7, 'b3'); put(1, 7, 'b2')
  put(6, 6, 'b1'); put(4, 6, 'b5'); put(2, 6, 'b4'); put(0, 6, 'b8')
  return {
    board,
    turn: 1,
    moves: [],
    captured: { 1: [], 2: [] },
    lastMove: null,
    lastCaptures: [],
    quiet: 0, // 无吃子/无进穴步数（判和用）
    over: false,
    winner: 0,
    resultText: '',
    statusText: '',
  }
}

const sideOf = p => SIDE_OF[p[0]]
const rankOf = p => +p[1]
const inB = (x, y) => x >= 0 && x < W && y >= 0 && y < H
const other = n => (n === 1 ? 2 : 1)

/** 跳河：返回从 from 沿 (dx,dy) 跳河后的落点，无则 -1。狮虎专用，途中河内有鼠则被阻挡 */
function riverJumpLanding(board, from, dx, dy) {
  const x = from % W, y = (from / W) | 0
  // 必须紧邻河岸且方向朝河
  let cx = x + dx, cy = y + dy
  if (!isRiver(cy * W + cx)) return -1
  const across = []
  while (inB(cx, cy) && isRiver(cy * W + cx)) {
    if (board[cy * W + cx]) return -1 // 河中有鼠（任何一方的鼠）阻挡
    across.push(cy * W + cx)
    cx += dx; cy += dy
  }
  return inB(cx, cy) ? cy * W + cx : -1
}

/** 走法是否合法（不含终点战斗判定），返回终点或 -1 */
function canStep(board, from, to) {
  const p = board[from]
  const x = from % W, y = (from / W) | 0
  const tx = to % W, ty = (to / W) | 0
  if (Math.abs(tx - x) + Math.abs(ty - y) !== 1) return false
  const targetWater = isRiver(to)
  if (targetWater && rankOf(p) !== 1) return false      // 只有鼠能入水（鼠上岸是普通走子）
  return true
}

/** 战斗判定：attacker 从 from 攻击 defender（defender 在 to）。返回 true = 可吃 */
function canCapture(board, attacker, defender, from, to) {
  const ar0 = rankOf(attacker), dr0 = rankOf(defender)
  // 水陆不得互吃（水中鼠只能与水中鼠互吃，也不能从水里吃岸上的象）
  if (isRiver(from) !== isRiver(to)) return false
  // 守方在攻方（attacker 一方）陷阱中 → 战力 0，攻方任何兽可吃
  if (trapOwner(to) === SIDE_OF[attacker[0]]) return true
  // 攻方身处敌方陷阱 → 失去战斗力，不能吃任何子（只能走出陷阱/走空格）
  if (trapOwner(from) === SIDE_OF[defender[0]]) return false
  if (ar0 === 1 && dr0 === 8) return true  // 鼠吃象（此时必在岸上）
  if (ar0 === 8 && dr0 === 1) return false // 象不能吃鼠
  return ar0 >= dr0
}

function pseudoTargets(board, from) {
  const p = board[from]
  const out = []
  const x = from % W, y = (from / W) | 0
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const tx = x + dx, ty = y + dy
    if (!inB(tx, ty)) continue
    const to = ty * W + tx
    if (canStep(board, from, to)) out.push(to)
    // 狮虎跳河（只在岸上发起）
    if ((rankOf(p) === 7 || rankOf(p) === 6) && !isRiver(from)) {
      const land = riverJumpLanding(board, from, dx, dy)
      if (land >= 0) out.push(land)
    }
  }
  return out
}

export function legalMovesFrom(state, from) {
  const p = state.board[from]
  if (!p || state.over || sideOf(p) !== state.turn) return []
  return pseudoTargets(state.board, from)
    .filter(to => {
      const q = state.board[to]
      if (q && sideOf(q) === sideOf(p)) return false
      if (to === DENS[sideOf(p)]) return false           // 不能进自己穴
      if (q && !canCapture(state.board, p, q, from, to)) return false
      return true
    })
    .map(to => ({ from, to }))
}

export function allLegalMoves(state, player = state.turn) {
  const out = []
  for (let i = 0; i < CELLS; i++) {
    const p = state.board[i]
    if (p && sideOf(p) === player) out.push(...legalMovesFrom(state, i))
  }
  return out
}

export function serverTurn(state) { return state.turn }

export function applyAction(state, action) {
  if (action.resign) {
    if (state.over) return { ok: false, error: '对局已结束' }
    const loser = state.turn
    return { ok: true, state: { ...state, over: true, winner: other(loser), resultText: `${loser === 1 ? '蓝' : '红'}方认输` } }
  }
  if (state.over) return { ok: false, error: '对局已结束' }
  const { from, to } = action
  if (!(from >= 0 && from < CELLS) || !(to >= 0 && to < CELLS)) return { ok: false, error: '坐标越界' }
  const p = state.board[from]
  if (!p) return { ok: false, error: '起点没有棋子' }
  if (sideOf(p) !== state.turn) return { ok: false, error: '不能移动对方的棋子' }
  if (!legalMovesFrom(state, from).some(m => m.to === to)) return { ok: false, error: '这只动物无法这样走' }

  const board = state.board.slice()
  const prey = board[to]
  board[to] = p
  board[from] = null

  const captured = { ...state.captured }
  const lastCaptures = []
  if (prey) {
    captured[state.turn] = [...captured[state.turn], prey]
    lastCaptures.push(to)
  }

  const moves = [...state.moves, `${pieceChar(p)} ${coordName(from)}→${coordName(to)}`]
  let next = { ...state, board, moves, captured, lastMove: { from, to }, lastCaptures, statusText: '' }

  const enemyDen = DENS[other(state.turn)]
  const quiet = prey || to === enemyDen ? 0 : state.quiet + 1

  if (prey) next.statusText = `吃掉${pieceChar(prey)}`
  if (to === enemyDen) {
    next = { ...next, over: true, winner: state.turn, resultText: `${state.turn === 1 ? '蓝' : '红'}方攻入兽穴`, quiet: 0 }
  } else if (board.every(c => !c || sideOf(c) === state.turn)) {
    next = { ...next, over: true, winner: state.turn, resultText: `${other(state.turn) === 1 ? '蓝' : '红'}方全军覆没`, quiet: 0 }
  } else if (quiet >= 50) {
    next = { ...next, over: true, winner: 0, resultText: '50 步无进展，和棋' }
  } else {
    next = { ...next, turn: other(state.turn), quiet }
    if (!allLegalMoves(next, next.turn).length) {
      next = { ...next, over: true, winner: state.turn, resultText: `${next.turn === 1 ? '蓝' : '红'}方无子可动` }
    }
  }
  return { ok: true, state: next }
}
