// 国际象棋 AI：子力 + 位置表 + 多重卷积（棋子密度/中心控制平面）评估，α-β 迭代加深搜索。
// 四档：简单（一步浅算 + 大噪声，前三随机）/ 普通（两层）/ 困难（三层 + 排序剪枝）/ 无法战胜（四层深算）。
import * as engine from './engine.js'
import { convLayer, poolGlobal } from '../cnn.js'
import { alphaBeta, levelConf } from '../search.js'

const VAL = { P: 100, N: 305, B: 330, R: 500, Q: 950, K: 0 }

// 兵/马/象/车/后 的位置表（白方视角，y=0 为黑方底线，与引擎坐标一致）
const PST = {
  P: [0, 0, 0, 0, 0, 0, 0, 0, 60, 60, 60, 60, 60, 60, 60, 60, 12, 18, 26, 34, 34, 26, 18, 12, 6, 10, 18, 26, 26, 18, 10, 6, 2, 6, 12, 20, 20, 12, 6, 2, 4, -2, -4, 2, 2, -4, -2, 4, 4, 6, 6, -10, -10, 6, 6, 4, 0, 0, 0, 0, 0, 0, 0, 0],
  N: [-50, -30, -20, -20, -20, -20, -30, -50, -30, -10, 0, 4, 4, 0, -10, -30, -20, 4, 14, 18, 18, 14, 4, -20, -20, 2, 18, 22, 22, 18, 2, -20, -20, 4, 18, 22, 22, 18, 4, -20, -20, 2, 14, 18, 18, 14, 2, -20, -30, -10, 0, 2, 2, 0, -10, -30, -50, -30, -20, -20, -20, -20, -30, -50],
  B: [-16, -8, -8, -8, -8, -8, -8, -16, -8, 4, 0, 0, 0, 0, 4, -8, -8, 8, 8, 8, 8, 8, 8, -8, -8, 0, 8, 10, 10, 8, 0, -8, -8, 4, 4, 10, 10, 4, 4, -8, -8, 0, 8, 8, 8, 8, 0, -8, -8, 0, 0, 0, 0, 0, 0, -8, -16, -8, -14, -8, -8, -14, -8, -16],
  R: [0, 0, 0, 0, 0, 0, 0, 0, 8, 12, 12, 12, 12, 12, 12, 8, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, 0, 0, 4, 8, 8, 4, 0, 0],
  Q: [-16, -8, -8, -4, -4, -8, -8, -16, -8, 0, 2, 0, 0, 2, 0, -8, -8, 2, 2, 2, 2, 2, 2, -8, -4, 0, 2, 2, 2, 2, 0, -4, -4, 0, 2, 2, 2, 2, 0, -4, -8, 2, 2, 2, 2, 2, 2, -8, -8, 0, 2, 0, 0, 2, 0, -8, -16, -8, -8, -4, -4, -8, -8, -16],
  K: [-40, -40, -40, -45, -45, -40, -40, -40, -40, -40, -40, -45, -45, -40, -40, -40, -40, -40, -40, -45, -45, -40, -40, -40, -40, -40, -40, -45, -45, -40, -40, -40, -30, -30, -30, -35, -35, -30, -30, -30, -20, -25, -25, -30, -30, -25, -25, -20, 8, 8, -8, -12, -12, -8, 8, 8, 16, 20, 4, 0, 0, 4, 22, 16],
}

// 卷积核：己方/对方棋子密度 + 中心梯度
const L1 = [
  { kh: 3, kw: 3, c: [[0.5, 0.7, 0.5, 0.7, 2, 0.7, 0.5, 0.7, 0.5]], bias: -0.2 },
  { kh: 3, kw: 3, c: [null, [0.5, 0.7, 0.5, 0.7, 2, 0.7, 0.5, 0.7, 0.5]], bias: -0.2 },
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 2, 1, 1, 1, 1]], bias: 0 },
]
const L2 = [
  { kh: 3, kw: 3, c: [[1, 1, 1, 1, 1, 1, 1, 1, 1]] },
  { kh: 3, kw: 3, c: [null, [1, 1, 1, 1, 1, 1, 1, 1, 1]] },
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 1, 1, 1, 1, 1]] },
]
const HEAD = [0.5, 0.2, -0.5, -0.2, 0.6, 0.25, -0.6, -0.25, 0.4, 0.15, -0.4, -0.15]

// 当前局面在引擎局面历史中的出现次数（三次重复判和 → AI 应主动规避）
const FILES = 'abcdefgh'
function repeatCount(state) {
  if (!state.posCounts) return 0
  const cast = (state.castling.wK ? 'K' : '') + (state.castling.wQ ? 'Q' : '') + (state.castling.bK ? 'k' : '') + (state.castling.bQ ? 'q' : '')
  const epf = state.ep >= 0 ? FILES[state.ep % 8] + (((state.ep / 8) | 0) + 1) : '-'
  const key = state.board.map(p => p ?? '.').join(',') + `|${state.turn}|${cast}|${epf}`
  return state.posCounts[key] ?? 0
}

function cnnEval(state, viewer) {
  const pMine = new Float32Array(64)
  const pFoe = new Float32Array(64)
  const pCenter = new Float32Array(64)
  for (let i = 0; i < 64; i++) {
    const p = state.board[i]
    if (p) {
      const mine = (p[0] === 'w' ? 1 : 2) === viewer
      const v = Math.min(1, (VAL[p[1]] ?? 0) / 900)
      if (mine) pMine[i] = v
      else pFoe[i] = v
    }
    const x = i % 8, y = (i / 8) | 0
    pCenter[i] = 1 - (Math.abs(x - 3.5) + Math.abs(y - 3.5)) / 7
  }
  const l1 = convLayer([pMine, pFoe, pCenter], 8, 8, L1)
  const l2 = convLayer(l1, 8, 8, L2)
  const feats = poolGlobal(l2, 8, 8)
  let s = 0
  for (let i = 0; i < HEAD.length; i++) s += HEAD[i] * (feats[i] ?? 0)
  return s * 120
}

function evaluate(state) {
  const me = state.turn
  let mat = 0, pst = 0
  for (let i = 0; i < 64; i++) {
    const p = state.board[i]
    if (!p) continue
    const mine = (p[0] === 'w' ? 1 : 2) === me
    const v = VAL[p[1]] ?? 0
    const t = PST[p[1]]?.[mine ? 63 - i : i] ?? 0 // 黑方镜像
    mat += mine ? v : -v
    pst += mine ? t : -t
  }
  return mat + pst * 0.9 + cnnEval(state, me) * 0.1 - repeatCount(state) * 60 // 重复局面惩罚：主动规避三次重复
}

export function pickMove(state, level = 'normal') {
  if (state.over) return null
  const conf = levelConf(level, {
    easy: { depth: 1, noise: 120, timeMs: 150 },
    normal: { depth: 2, noise: 18, timeMs: 400 },
    hard: { depth: 3, noise: 0, topK: 18, timeMs: 900 },
    master: { depth: 4, noise: 0, topK: 20, timeMs: 1400 },
  }[level] || {})

  const gen = s => engine.allLegalMoves(s, s.turn)
  const apply = (s, m) => engine.applyAction(s, { from: m.from, to: m.to, promo: m.flag === 'promo' ? 'q' : undefined })

  const r = alphaBeta({
    state,
    genMoves: s => engine.allLegalMoves(s, s.turn),
    apply: (s, m) => engine.applyAction(s, { from: m.from, to: m.to, promo: m.flag === 'promo' ? 'q' : undefined }),
    evaluate,
    isOver: s => s.over,
    winnerOf: s => s.winner,
    // 困难/无法战胜：静态吃子延伸（按被吃子价值降序），消除水平线效应
    capturesOf: level === 'easy' || level === 'normal' ? null
      : s => engine.allLegalMoves(s, s.turn)
        .filter(m => m.capture)
        .sort((a, b) => (VAL[s.board[b.to]?.[1]] ?? 0) - (VAL[s.board[a.to]?.[1]] ?? 0)),
    ...conf,
  })
  if (!r.move) return null
  // 升变：默认升后（引擎 target flag 标记 promo 的走法）
  const promo = r.move.flag === 'promo' ? 'q' : undefined
  return { from: r.move.from, to: r.move.to, promo }
}
