// 中国象棋 AI：子力 + 兵种过河加成 + 多重卷积（兵力分布/过河纵深平面）评估，α-β 迭代加深搜索。
// 四档：简单（一步浅算 + 大噪声）/ 普通（两层）/ 困难（三层 + 排序剪枝）/ 无法战胜（四层深算）。
import * as engine from './engine.js'
import { convLayer, poolGlobal } from '../cnn.js'
import { alphaBeta, levelConf } from '../search.js'

const W = 9, H = 10
const VAL = { K: 10000, R: 900, C: 460, N: 420, B: 200, A: 200, P: 100 }
const ADV = { P: 20, N: 12, C: 6, R: 3 } // 过河加成（兵种）

function planesOf(state, viewer) {
  const pMine = new Float32Array(W * H)
  const pFoe = new Float32Array(W * H)
  const pRiver = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const p = state.board[i]
    if (p) {
      const mine = (p[0] === 'r' ? 1 : 2) === viewer
      const v = Math.min(1, (VAL[p[1]] ?? 0) / 600)
      if (mine) pMine[i] = v
      else pFoe[i] = v
    }
    const y = (i / W) | 0
    // 过河纵深（以 viewer 进攻方向为正）
    pRiver[i] = viewer === 1 ? (4 - y) / 9 : (y - 4) / 9
  }
  return [pMine, pFoe, pRiver]
}

const L1 = [
  { kh: 3, kw: 3, c: [[0.5, 0.7, 0.5, 0.7, 2, 0.7, 0.5, 0.7, 0.5]], bias: -0.2 },
  { kh: 3, kw: 3, c: [null, [0.5, 0.7, 0.5, 0.7, 2, 0.7, 0.5, 0.7, 0.5]], bias: -0.2 },
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 1.5, 1, 1, 1, 1]], bias: 0 },
]
const L2 = [
  { kh: 3, kw: 3, c: [[1, 1, 1, 1, 1, 1, 1, 1, 1]] },
  { kh: 3, kw: 3, c: [null, [1, 1, 1, 1, 1, 1, 1, 1, 1]] },
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 1, 1, 1, 1, 1]] },
]
const HEAD = [0.5, 0.2, -0.5, -0.2, 0.6, 0.25, -0.6, -0.25, 0.5, 0.2, -0.5, -0.2]

function cnnEval(state, viewer) {
  const l1 = convLayer(planesOf(state, viewer), W, H, L1)
  const l2 = convLayer(l1, W, H, L2)
  const feats = poolGlobal(l2, W, H)
  let s = 0
  for (let i = 0; i < HEAD.length; i++) s += HEAD[i] * (feats[i] ?? 0)
  return s * 130
}

function evaluate(state) {
  const me = state.turn
  let mat = 0, pos = 0
  for (let i = 0; i < W * H; i++) {
    const p = state.board[i]
    if (!p) continue
    const mine = (p[0] === 'r' ? 1 : 2) === me
    const y = (i / W) | 0
    let v = VAL[p[1]] ?? 0
    const crossed = p[0] === 'r' ? y <= 4 : y >= 5
    if (crossed && ADV[p[1]]) v += ADV[p[1]]
    if (p[1] === 'P' && crossed) v += p[0] === 'r' ? (4 - y) * 4 : (y - 5) * 4
    mat += mine ? v : -v
    // 车炮占肋线微加分
    const x = i % W
    if ((p[1] === 'R' || p[1] === 'C') && (x === 3 || x === 5)) pos += mine ? 4 : -4
  }
  return mat + pos + cnnEval(state, me) * 0.1 // cnn 仅微调，子力主导
}

export function pickMove(state, level = 'normal') {
  if (state.over) return null
  const conf = levelConf(level, {
    easy: { depth: 1, noise: 120, timeMs: 150 },
    normal: { depth: 2, noise: 18, timeMs: 400 },
    hard: { depth: 3, noise: 0, topK: 16, timeMs: 900 },
    master: { depth: 4, noise: 0, topK: 18, timeMs: 1400 },
  }[level] || {})

  const r = alphaBeta({
    state,
    genMoves: s => engine.allLegalMoves(s, s.turn),
    apply: (s, m) => engine.applyAction(s, { from: m.from, to: m.to }),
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
  return r.move ? { from: r.move.from, to: r.move.to } : null
}
