// 跳棋（中国跳棋）引擎 —— 支持 2/3/4/6 人。玩家 1 = 红方（底部营），颜色依次红蓝绿黄紫橙。
// 棋盘：六角星 121 孔（中央六边形 61 + 六个营各 10 孔），轴坐标 (q, r)。
// 营位配置：2 人 = 对面营（3 vs 0）；3 人 = 间隔三营（3/1/5，目标为对面空营）；
//           4 人 = 四营（空两个相对营：3/4/0/1）；6 人 = 全部六营。目标 = 各自出发营的正对面。
// 走法：相邻一步，或连续跳（隔一子跳到其身后空位，可连跳、可跳过任意颜色棋子，单回合内不重复落点）；
//       不能落回己方出发营；已进入目标营的棋子只能在营内移动；
//       先把十枚棋子全部送入对面营者名列第一，其余玩家继续争名次，只剩一名未完成时结束；
//       三次重复局面判和；无子可动判负；300 步未分胜负判和。

export const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]
export const PLAYER_COLORS = [1, 2, 3, 4, 5, 6] // 玩家编号即颜色编号
const LETTERS = 'ABCDEFGHIJKLMNOPQR'
export function coordName(idx) {
  const { q, r } = CELLS[idx]
  return `${LETTERS[q + 8]}${r + 9}`
}
export const COUNTS = [2, 3, 4, 6]
const CAMP_SEQ = { 2: [3, 0], 3: [3, 1, 5], 4: [3, 4, 0, 1], 6: [3, 4, 5, 0, 1, 2] } // 各人数的出发营（玩家 1 从底部营起）

// ── 棋盘几何 ──
export const CELLS = (() => {
  const list = []
  const key = (q, r) => `${q},${r}`
  const seen = new Set()
  const add = (q, r, camp) => {
    const k = key(q, r)
    if (seen.has(k)) return
    seen.add(k)
    list.push({ q, r, camp })
  }
  // 中央六边形（|q|,|r|,|q+r| ≤ 4）
  for (let r = -4; r <= 4; r++) {
    for (let q = Math.max(-4, -4 - r); q <= Math.min(4, 4 - r); q++) add(q, r, -1)
  }
  // 六个营：以上方营为模板旋转 60° × 5
  let camp = []
  for (let r = -8; r <= -5; r++) for (let q = -r - 4; q <= 4; q++) camp.push([q, r])
  let cur = camp
  for (let c = 0; c < 6; c++) {
    for (const [q, r] of cur) add(q, r, c)
    cur = cur.map(([q, r]) => [-r, q + r])
  }
  list.sort((a, b) => a.r - b.r || a.q - b.q)
  return list
})()

const IDX = new Map(CELLS.map((c, i) => [`${c.q},${c.r}`, i]))
const at = (q, r) => IDX.get(`${q},${r}`)

/** 营 → 孔位下标 */
export const CAMP_CELLS = (() => {
  const m = {}
  CELLS.forEach((c, i) => { if (c.camp >= 0) (m[c.camp] ??= []).push(i) })
  return m
})()

/** 渲染坐标（point-up 星形） */
export function cellXY(idx) {
  const { q, r } = CELLS[idx]
  return [q + r / 2, r * 0.8660254]
}

export function createState(options = {}) {
  const count = COUNTS.includes(options.count) ? options.count : 2
  const camps = CAMP_SEQ[count]
  const board = new Array(CELLS.length).fill(0)
  camps.forEach((camp, idx) => {
    for (const i of CAMP_CELLS[camp]) board[i] = idx + 1
  })
  return {
    count,
    camps,                // 玩家 i+1 的出发营
    board,
    turn: 1,
    moves: [],
    lastMove: null,
    ply: 0,
    finished: [],         // 已完成排名的玩家（1 = 第一名）
    hashes: [boardKey(board)], // 局面历史（三次重复判和）
    over: false,
    winner: 0,
    resultText: '',
    statusText: '',
  }
}

function boardKey(board) { return board.join('') }

/** 玩家 p 的目标营（出发营的正对面） */
export function targetCampOf(state, player) {
  return (state.camps[player - 1] + 3) % 6
}

/** 行棋方轮转：跳过已完成排名的玩家 */
function nextTurn(state) {
  let t = state.turn
  for (let k = 0; k < state.count; k++) {
    t = (t % state.count) + 1
    if (!state.finished.includes(t)) return t
  }
  return t
}

/** from 出发的全部落点（一步 + 连跳 BFS）。已进入目标营的棋子只能在营内移动 */
function reachable(board, from, player, target, home) {
  const { q, r } = CELLS[from]
  const locked = CELLS[from].camp === target
  const allow = i => !locked || CELLS[i].camp === target
  const out = []
  const seen = new Set([from])
  // 一步
  for (const [dq, dr] of DIRS) {
    const i = at(q + dq, r + dr)
    if (i !== undefined && board[i] === 0 && CELLS[i].camp !== home && allow(i)) out.push({ from, to: i, jump: false })
  }
  // 连跳
  const queue = [from]
  while (queue.length) {
    const cur = queue.shift()
    const cq = CELLS[cur].q, cr = CELLS[cur].r
    for (const [dq, dr] of DIRS) {
      const mid = at(cq + dq, cr + dr)
      if (mid === undefined || board[mid] === 0) continue
      const land = at(cq + 2 * dq, cr + 2 * dr)
      if (land === undefined || board[land] !== 0 || seen.has(land)) continue
      if (!allow(land)) continue
      seen.add(land)
      if (CELLS[land].camp !== home) out.push({ from, to: land, jump: true })
      queue.push(land)
    }
  }
  return out
}

export function legalMovesFrom(state, from) {
  const p = state.board[from]
  if (!p || state.over || p !== state.turn) return []
  return reachable(state.board, from, p, targetCampOf(state, p), state.camps[p - 1])
}

export function allLegalMoves(state, player = state.turn) {
  if (state.finished.includes(player)) return []
  const target = targetCampOf(state, player)
  const home = state.camps[player - 1]
  const out = []
  for (let i = 0; i < CELLS.length; i++) {
    if (state.board[i] === player) out.push(...reachable(state.board, i, player, target, home))
  }
  return out
}

export function serverTurn(state) { return state.turn }

export function applyAction(state, action) {
  if (action.resign) {
    if (state.over) return { ok: false, error: '对局已结束' }
    const loser = state.turn
    const finished = [...state.finished, loser]
    const alive = []
    for (let p = 1; p <= state.count; p++) if (!finished.includes(p)) alive.push(p)
    if (alive.length <= 1) {
      const winner = alive[0] ?? loser
      return { ok: true, state: { ...state, over: true, winner, resultText: winner ? `${SIDE_NAME[state.count][winner]}方获胜（${SIDE_NAME[state.count][loser]}方认输）` : '对局结束' } }
    }
    return { ok: true, state: { ...state, finished, turn: nextTurn({ ...state, finished }), moves: [...state.moves, `${SIDE_NAME[state.count][loser]}方认输`] } }
  }
  if (state.over) return { ok: false, error: '对局已结束' }
  const { from, to } = action
  const p = state.board[from]
  if (!p) return { ok: false, error: '起点没有棋子' }
  if (p !== state.turn) return { ok: false, error: '不能移动对方的棋子' }
  if (!reachable(state.board, from, p, targetCampOf(state, p)).some(m => m.to === to)) return { ok: false, error: '这颗棋子无法到达该位置' }

  const board = state.board.slice()
  board[from] = 0
  board[to] = p
  const key = boardKey(board)
  const hashes = [...state.hashes, key]
  const moves = [...state.moves, `${SIDE_NAME[state.count][p]} ${coordName(from)}→${coordName(to)}`]
  let next = {
    ...state,
    board,
    moves,
    lastMove: { from, to },
    ply: state.ply + 1,
    hashes,
    statusText: '',
  }

  // 同一局面第三次出现 → 判和
  const reps = hashes.reduce((n, h) => n + (h === key ? 1 : 0), 0)
  if (reps >= 3) {
    return { ok: true, state: { ...next, over: true, winner: 0, resultText: '三次重复局面，和棋' } }
  }

  // 十子全部进入对面营 → 完成一次排名；只剩一名未完成时结束
  const target = targetCampOf(state, p)
  if (CAMP_CELLS[target].every(i => board[i] === p)) {
    const finished = [...next.finished, p]
    next = { ...next, finished }
    if (finished.length >= state.count - 1) {
      const alive = []
      for (let q = 1; q <= state.count; q++) if (!finished.includes(q)) alive.push(q)
      return { ok: true, state: { ...next, over: true, winner: finished[0], resultText: `${SIDE_NAME[state.count][finished[0]]}方率先占满对面营${alive.length === 1 ? `（${SIDE_NAME[state.count][alive[0]]}方垫底）` : ''}` } }
    }
    next = { ...next, statusText: `${SIDE_NAME[state.count][p]}方完成第 ${finished.length} 名` }
  }

  next = { ...next, turn: nextTurn(next) }
  // 无子可动：该玩家垫底淘汰；只剩一名未完成时结束
  if (!allLegalMoves(next, next.turn).length) {
    const stuck = next.turn
    const finished = [...next.finished, stuck]
    next = { ...next, finished }
    const alive = []
    for (let q = 1; q <= state.count; q++) if (!finished.includes(q)) alive.push(q)
    if (alive.length <= 1) {
      const winner = alive[0] ?? finished[0]
      next = { ...next, over: true, winner, resultText: `${SIDE_NAME[state.count][stuck]}方无子可动${winner ? `，${SIDE_NAME[state.count][winner]}方获胜` : ''}` }
    } else {
      next = { ...next, statusText: `${SIDE_NAME[state.count][stuck]}方无子可动，垫底` }
      next = { ...next, turn: nextTurn(next) }
    }
  } else if (next.ply >= Math.max(300, state.count * 150)) {
    next = { ...next, over: true, winner: 0, resultText: '步数用尽未分胜负，和棋' }
  }
  return { ok: true, state: next }
}

export const SIDE_NAME = {
  2: { 1: '红', 2: '蓝' },
  3: { 1: '红', 2: '蓝', 3: '绿' },
  4: { 1: '红', 2: '蓝', 3: '绿', 4: '黄' },
  6: { 1: '红', 2: '蓝', 3: '绿', 4: '黄', 5: '紫', 6: '橙' },
}
