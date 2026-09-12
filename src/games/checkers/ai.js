// 跳棋（中国跳棋）AI：贪心图距离推进 + 前瞻防死锁 + 阵型微调（多重卷积）。
// 支持 2/3/4/6 人：距离场按「目标营」预计算（六营各一场），任意人数配置通用。
// 跳棋无吃子、对手无法阻止我方推进，故核心策略是确定性地最小化全队图距离；
// 前瞻搜索只用于验证「走完后仍不会被堵死」，而非差值博弈。
import * as engine from './engine.js'
import { convLayer, poolGlobal } from '../cnn.js'

// ── 图距离：各营多源 BFS（六方向邻接）→ DIST_TO[camp][cell] ──
const IDX_OF = new Map(engine.CELLS.map((c, i) => [`${c.q},${c.r}`, i]))
const ADJ = engine.CELLS.map(({ q, r }) => {
  const out = []
  for (const [dq, dr] of engine.DIRS) {
    const j = IDX_OF.get(`${q + dq},${r + dr}`)
    if (j !== undefined) out.push(j)
  }
  return out
})
const DIST_TO = {}
for (let camp = 0; camp < 6; camp++) {
  const dist = new Array(engine.CELLS.length).fill(Infinity)
  const queue = []
  for (const i of engine.CAMP_CELLS[camp]) { dist[i] = 0; queue.push(i) }
  for (let h = 0; h < queue.length; h++) {
    const cur = queue[h]
    for (const nb of ADJ[cur]) {
      if (dist[nb] === Infinity) { dist[nb] = dist[cur] + 1; queue.push(nb) }
    }
  }
  DIST_TO[camp] = dist
}
const MAX_D = Math.max(...DIST_TO[0])

function distOf(state, player, cell) {
  return DIST_TO[engine.targetCampOf(state, player)][cell]
}

/** 落子后我方还能获得的最大单步图距离收益（0 = 已被堵死/已进营） */
function bestFutureGain(state, player, cap = 34) {
  let best = 0
  const moves = engine.allLegalMoves(state, player)
  for (let k = 0; k < moves.length && k < cap; k++) {
    const g = distOf(state, player, moves[k].from) - distOf(state, player, moves[k].to)
    if (g > best) best = g
    if (best >= 4) break
  }
  return best
}

// ── 多重卷积阵型评估（17×9 栅格）：仅作为同收益走法间的 tie-break ──
const RW = 9, RH = 17
const QMIN = []
for (let r = -8; r <= 8; r++) QMIN.push(Math.max(-4, -4 - r))

function rasterOf(state, player) {
  const pMine = new Float32Array(RW * RH)
  const pFoe = new Float32Array(RW * RH)
  const pAdv = new Float32Array(RW * RH)
  for (let i = 0; i < engine.CELLS.length; i++) {
    const c = engine.CELLS[i]
    const idx = (c.r + 8) * RW + (c.q - QMIN[c.r + 8])
    const v = state.board[i]
    if (v === player) pMine[idx] = 1
    else if (v) pFoe[idx] = 1
    pAdv[idx] = 1 - distOf(state, player, i) / 20
  }
  return [pMine, pFoe, pAdv]
}
const L1 = [
  { kh: 3, kw: 3, c: [[1, 1, 1, 1, 2, 1, 1, 1, 1]], bias: -0.4 },
  { kh: 3, kw: 3, c: [null, [1, 1, 1, 1, 2, 1, 1, 1, 1]], bias: -0.4 },
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 3, 1, 1, 1, 1]], bias: 0 },
]
const L2 = [
  { kh: 3, kw: 3, c: [[1, 1, 1, 1, 1, 1, 1, 1, 1]], bias: 0 },
  { kh: 3, kw: 3, c: [null, [1, 1, 1, 1, 1, 1, 1, 1, 1]], bias: 0 },
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 1, 1, 1, 1, 1]], bias: 0 },
]
const HEAD = [0.5, 0.2, -0.5, -0.2, 0.8, 0.35, -0.8, -0.35, 0.6, 0.25, -0.6, -0.25]

function cnnEval(state, viewer) {
  const planes = rasterOf(state, viewer)
  const l1 = convLayer(planes, RW, RH, L1)
  const l2 = convLayer(l1, RW, RH, L2)
  const feats = poolGlobal(l2, RW, RH)
  let s = 0
  for (let i = 0; i < HEAD.length; i++) s += HEAD[i] * (feats[i] ?? 0)
  return s
}

export function pickMove(state, level = 'normal') {
  if (state.over) return null
  const me = state.turn
  const moves = engine.allLegalMoves(state, me)
  if (!moves.length) return null

  const cfg = {
    easy: { gainW: 10, lagW: 0, lookAhead: false, noise: 80, campW: 20 },
    normal: { gainW: 100, lagW: 3, lookAhead: false, noise: 10, campW: 60 },
    hard: { gainW: 100, lagW: 6, lookAhead: true, noise: 4, campW: 80 },
    master: { gainW: 100, lagW: 8, lookAhead: true, noise: 0, campW: 100 },
  }[level] || { gainW: 100, lagW: 6, lookAhead: true, noise: 4, campW: 80 }

  const target = engine.targetCampOf(state, me)
  const inCamp = i => engine.CELLS[i].camp === target

  let best = null, bestV = -Infinity
  for (const m of moves) {
    const gain = distOf(state, me, m.from) - distOf(state, me, m.to)
    let v = gain * cfg.gainW
    // 落后子优先推进（最远子早走，避免终局拖尾）
    v += distOf(state, me, m.from) * cfg.lagW
    // 进营加固
    if (inCamp(m.to)) v += cfg.campW
    if (inCamp(m.from) && !inCamp(m.to)) v -= 140 // 尽量不外调已进营的子，但保留腾位可能
    // 走完后我方是否仍畅通（防自堵死锁）
    if (cfg.lookAhead) {
      const r = engine.applyAction(state, m)
      if (r.ok) {
        const foe = r.state.turn
        // 对方所有回应中，我方后续最佳增益的最小值 = 该步的「畅通度」
        let worst = Infinity
        const foeMoves = engine.allLegalMoves(r.state, foe)
        const probe = foeMoves.length > 24 ? 24 : foeMoves.length
        for (let k = 0; k < probe; k++) {
          const rr = engine.applyAction(r.state, foeMoves[k])
          if (!rr.ok) continue
          worst = Math.min(worst, bestFutureGain(rr.state, me))
        }
        if (worst === Infinity) worst = bestFutureGain(r.state, me)
        v += worst * 30
        // 走完后的局面若已在历史中出现 → 轻罚（主动规避三次重复判和，仅 tie-break 级）
        const key2 = r.state.board.join('')
        let rep2 = 0
        for (const h of r.state.hashes) if (h === key2) rep2++
        if (rep2 >= 2) v -= 30 * rep2
      }
    }
    v += cnnEval(state, me) * 0.6 // 阵型微调
    v += Math.random() * cfg.noise
    if (v > bestV) { bestV = v; best = m }
  }
  return best ? { from: best.from, to: best.to } : null
}
