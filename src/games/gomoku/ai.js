// 五子棋 AI：多重卷积评估（棋型平面）+ 连线威胁评分 + α-β 搜索（候选域剪枝）。
import * as engine from './engine.js'
import { convLayer, poolGlobal } from '../cnn.js'
import { alphaBeta, levelConf } from '../search.js'

const SIZE = 15
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]]

function planesOf(state, player) {
  const pMine = new Float32Array(SIZE * SIZE)
  const pFoe = new Float32Array(SIZE * SIZE)
  const pCenter = new Float32Array(SIZE * SIZE)
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (state.board[i] === player) pMine[i] = 1
    else if (state.board[i]) pFoe[i] = 1
    const x = i % SIZE, y = (i / SIZE) | 0
    pCenter[i] = 1 - (Math.abs(x - 7) + Math.abs(y - 7)) / 14
  }
  return [pMine, pFoe, pCenter]
}

const L1 = [
  { kh: 3, kw: 3, c: [[1, 1, 1, 1, 2, 1, 1, 1, 1]], bias: -0.3 },  // 己方连接密度
  { kh: 3, kw: 3, c: [null, [1, 1, 1, 1, 2, 1, 1, 1, 1]], bias: -0.3 },
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 1, 1, 1, 1, 1]], bias: 0 },
]
const L2 = [
  { kh: 3, kw: 3, c: [[1, 1, 1, 1, 1, 1, 1, 1, 1]] },
  { kh: 3, kw: 3, c: [null, [1, 1, 1, 1, 1, 1, 1, 1, 1]] },
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 1, 1, 1, 1, 1]] },
]
const HEAD = [1.3, 0.5, -1.3, -0.5, 0.8, 0.3, -0.8, -0.3, 0.6, 0.2, -0.6, -0.2]

function cnnEval(state, viewer) {
  const planes = planesOf(state, viewer)
  const l1 = convLayer(planes, SIZE, SIZE, L1)
  const l2 = convLayer(l1, SIZE, SIZE, L2)
  const feats = poolGlobal(l2, SIZE, SIZE)
  let s = 0
  for (let i = 0; i < HEAD.length; i++) s += HEAD[i] * (feats[i] ?? 0)
  return s * 220
}

/** 连线威胁分：对 p 方统计所有五连窗（活四/冲四/活三…），成五立即终结 */
const PATTERN = { live4: 1.2e5, rush4: 1.4e4, live3: 8e3, sleep3: 900, live2: 400, sleep2: 60 }
function patternsOf(state, p) {
  const b = state.board
  let score = 0
  for (const [dx, dy] of DIRS) {
    for (let y0 = 0; y0 < SIZE; y0++) for (let x0 = 0; x0 < SIZE; x0++) {
      const sx = x0 - dx * 4, sy = y0 - dy * 4
      if (sx < 0 || sx >= SIZE || sy < 0 || sy >= SIZE) continue
      let mine = 0, empty = 0, blocked = 0
      for (let k = 0; k < 5; k++) {
        const v = b[(sy + dy * k) * SIZE + (sx + dx * k)]
        if (v === p) mine++
        else if (v === 0) empty++
        else { blocked++; break }
      }
      if (blocked || mine + empty < 5) continue
      if (mine === 4 && empty === 1) score += empty === 1 && isOpen(b, sx, sy, dx, dy, p) ? PATTERN.live4 : PATTERN.rush4
      else if (mine === 3 && empty === 2) score += PATTERN.live3
      else if (mine === 2 && empty === 3) score += PATTERN.live2
      else if (mine === 1 && empty === 4) score += PATTERN.sleep2 * 0.1
    }
  }
  return score
}
function isOpen(b, sx, sy, dx, dy, p) {
  const ax = sx - dx, ay = sy - dy
  const bx = sx + dx * 5, by = sy + dy * 5
  const a = ax >= 0 && ax < SIZE && ay >= 0 && ay < SIZE ? b[ay * SIZE + ax] : -1
  const c = bx >= 0 && bx < SIZE && by >= 0 && by < SIZE ? b[by * SIZE + bx] : -1
  return a === 0 || c === 0
}

function evaluate(state) {
  const me = state.turn, foe = me === 1 ? 2 : 1
  return patternsOf(state, me) - patternsOf(state, foe) * 1.05 + cnnEval(state, me) * 0.14 // cnn 仅微调，棋型分主导
}

/** 候选域：已有棋子 2 格内空点 */
function candidates(state) {
  const { board } = state
  const cand = []
  const seen = new Set()
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 0) continue
    const x = i % SIZE, y = (i / SIZE) | 0
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || nx >= SIZE || ny < 0 || ny >= SIZE) continue
      const at = ny * SIZE + nx
      if (board[at] === 0 && !seen.has(at)) { seen.add(at); cand.push({ at }) }
    }
  }
  if (!cand.length) cand.push({ at: 7 * SIZE + 7 })
  return cand
}

export function pickMove(state, level = 'normal') {
  if (state.over) return null
  const conf = levelConf(level, {
    easy: { depth: 1, noise: 90, timeMs: 150 },
    normal: { depth: 2, noise: 14, timeMs: 350 },
    hard: { depth: 3, noise: 0, topK: 14, timeMs: 800 },
  }[level] || {})

  // 先取胜，再封住对手的成五点，避免限时搜索提前退出漏掉唯一防点。
  const gen = s => candidates(s)
  const moves = gen(state)
  for (const turn of [state.turn, 3 - state.turn]) {
    const forced = moves.find(m => engine.applyAction({ ...state, turn }, m).state?.winner === turn)
    if (forced) return forced
  }
  const apply = (s, m) => engine.applyAction(s, { at: m.at })

  const r = alphaBeta({
    state,
    genMoves: gen,
    apply,
    evaluate,
    isOver: s => s.over,
    winnerOf: s => s.winner,
    ...conf,
  })
  return r.move ? { at: r.move.at } : null
}
