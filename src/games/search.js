// 通用 α-β 负极大搜索：与具体棋种解耦，由各 ai.js 提供走法生成 / 落子 / 评估。
// 约定：evaluate(state) 从 state.turn 视角打分；genMoves(state) 生成 state.turn 的走法；
//       winnerOf(state) 在 isOver(state) 时返回胜者（0 = 平局）。
// 支持迭代加深、时间预算、根节点排序、候选剪枝（top-K）与评估噪声 —— 三档难度共用一套骨架。

const WIN = 1e9

/**
 * options:
 *   state / depth / timeMs / noise / topK / rand
 *   genMoves(state) → 走法数组（state.turn 的）
 *   apply(state, move) → { ok, state }（内部复用引擎 applyAction）
 *   evaluate(state) → 数字（state.turn 视角，正分有利）
 *   isOver(state) / winnerOf(state)
 *   capturesOf(state) → 吃子走法数组（启用静态吃子延伸，防止水平线效应误判）
 * 返回 { move, score, depth }（score 从根行棋方视角）
 */
export function alphaBeta(opts) {
  const {
    state, genMoves, apply, evaluate, isOver, winnerOf,
    capturesOf = null,
    timeMs = 600, rand = Math.random,
  } = opts
  const maxDepth = Math.max(1, opts.depth | 0)
  const noise = opts.noise || 0
  const topK = opts.topK || 0
  const deadline = Date.now() + timeMs
  const late = () => Date.now() > deadline

  function quiesce(s, alpha, beta, ply) {
    if (isOver(s)) return search(s, 0, alpha, beta, ply)
    const stand = evaluate(s)
    if (late() || ply >= 10) return stand
    if (stand >= beta) return stand
    if (stand > alpha) alpha = stand
    let best = stand
    const caps = capturesOf(s)
    if (caps.length > 12) caps.length = 12 // 吃子链过长时截断，防止罕见的长链爆炸
    for (const m of caps) {
      const r = apply(s, m)
      if (!r.ok) continue
      const v = -quiesce(r.state, -beta, -alpha, ply + 1)
      if (v > best) best = v
      if (best > alpha) alpha = best
      if (alpha >= beta || late()) break
    }
    return best
  }

  function search(s, depth, alpha, beta, ply) {
    if (isOver(s)) {
      const w = winnerOf(s)
      if (w === 0) return 0
      return w === s.turn ? WIN - ply : -(WIN - ply)
    }
    if (depth <= 0) {
      return capturesOf ? quiesce(s, alpha, beta, ply) : evaluate(s)
    }
    const moves = genMoves(s)
    if (!moves.length) return -(WIN - ply) // 无子可动判负
    if (topK && moves.length > topK && depth < maxDepth) {
      for (const m of moves) {
        if (late()) return evaluate(s)
        const r = apply(s, m)
        // 取负：evaluate 是对手（r.state.turn）视角，需转回本方视角再排序，
        // 否则 topK 保留的恰好是最差走法
        m._h = r.ok ? (isOver(r.state) ? 2 * WIN : -evaluate(r.state)) : -2 * WIN
      }
      moves.sort((a, b) => b._h - a._h)
      moves.length = topK
    }
    let best = -Infinity
    for (const m of moves) {
      const r = apply(s, m)
      if (!r.ok) continue
      const v = -search(r.state, depth - 1, -beta, -alpha, ply + 1)
      if (v > best) best = v
      if (best > alpha) alpha = best
      if (alpha >= beta || late()) break
    }
    return best === -Infinity ? -(WIN - ply) : best
  }

  const rootMoves = genMoves(state)
  if (!rootMoves.length) return { move: null, score: -WIN, depth: 0 }
  if (rootMoves.length === 1) return { move: rootMoves[0], score: 0, depth: 1 }

  let bestMove = rootMoves[0], bestScore = 0, reached = 0
  const orderScore = new Map()
  for (let d = 1; d <= maxDepth; d++) {
    const scored = []
    for (const m of rootMoves) {
      const r = apply(state, m)
      if (!r.ok) continue
      let v
      if (isOver(r.state)) {
        const w = winnerOf(r.state)
        v = w === 0 ? 0 : w === state.turn ? WIN : -WIN
      } else {
        v = -search(r.state, d - 1, -Infinity, Infinity, 1)
      }
      scored.push({ m, v })
      if (late()) break
    }
    if (!scored.length) break
    scored.sort((a, b) => (b.v - a.v) || (rand() - 0.5))
    if (!late() || !reached) {
      reached = d
      bestScore = scored[0].v
      bestMove = scored[0].m
      for (const { m, v } of scored) orderScore.set(m, v)
    }
    if (late() || Math.abs(bestScore) > WIN / 2) break
    rootMoves.sort((a, b) => (orderScore.get(b) ?? -Infinity) - (orderScore.get(a) ?? -Infinity))
  }

  // 噪声档：按最终分值排序后，简单档从前 40% 随机，普通档取扰动后的首选，避免每局雷同
  if (noise > 0) {
    const scored = []
    for (const m of rootMoves) {
      const os = orderScore.get(m)
      if (os === undefined) continue
      scored.push({ m, v: os + (rand() * 2 - 1) * noise })
    }
    if (scored.length) {
      scored.sort((a, b) => b.v - a.v)
      const pool = noise < 50 || scored[0].v > WIN / 2 ? [scored[0]] : scored.slice(0, Math.max(1, Math.round(scored.length * 0.4)))
      bestMove = pool[Math.floor(rand() * pool.length)].m
    }
  }

  return { move: bestMove, score: bestScore, depth: reached }
}

/** 三档难度基础参数；各棋种按分支度覆写 depth/topK/timeMs */
export const LEVELS = {
  easy: { depth: 1, noise: 90, topK: 0, timeMs: 120 },
  normal: { depth: 2, noise: 16, topK: 0, timeMs: 300 },
  hard: { depth: 3, noise: 2, topK: 0, timeMs: 700 },
}

export function levelConf(level, override = {}) {
  const base = LEVELS[level] || LEVELS.normal
  return { ...base, ...override }
}
