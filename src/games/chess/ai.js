// 国际象棋 AI（入门）：2 层浅搜索 —— 我方一步 + 对方最强回应对子力差的评估，带少量随机
import * as engine from './engine.js'

const VAL = { P: 100, N: 300, B: 320, R: 500, Q: 900, K: 20000 }

function material(board, player) {
  let v = 0
  for (const p of board) {
    if (!p) continue
    const side = p[0] === 'w' ? 1 : 2
    const sign = side === player ? 1 : -1
    v += sign * (VAL[p[1]] ?? 0)
  }
  return v
}

/** 中心偏好（鼓励出子，走法不呆） */
const CENTER = [
  0, 0, 1, 1, 1, 1, 0, 0,
  0, 1, 2, 2, 2, 2, 1, 0,
  1, 2, 3, 3, 3, 3, 2, 1,
  1, 2, 3, 4, 4, 3, 2, 1,
  1, 2, 3, 4, 4, 3, 2, 1,
  1, 2, 3, 3, 3, 3, 2, 1,
  0, 1, 2, 2, 2, 2, 1, 0,
  0, 0, 1, 1, 1, 1, 0, 0,
]

export function pickMove(state) {
  if (state.over) return null
  const me = state.turn
  const moves = engine.allLegalMoves(state, me)
  if (!moves.length) return null

  const scored = []
  for (const m of moves) {
    const r = engine.applyAction(state, { from: m.from, to: m.to, promo: 'q' })
    if (!r.ok) continue
    let v
    if (r.state.over) {
      v = r.state.winner === me ? 1e7 : r.state.winner === 0 ? 0 : -1e7
    } else {
      // 对方所有回应中对我最不利的子力结果（浅层防送子）
      let worst = Infinity
      const replies = engine.allLegalMoves(r.state, r.state.turn)
      for (let k = 0; k < replies.length; k++) {
        const rr = engine.applyAction(r.state, { from: replies[k].from, to: replies[k].to })
        if (!rr.ok) continue
        worst = Math.min(worst, material(rr.state.board, me))
        if (worst <= -1000) break
      }
      if (worst === Infinity) worst = material(r.state.board, me)
      v = worst + CENTER[m.to] * 2 + (m.capture ? 8 : 0)
    }
    scored.push({ move: m, v: v + Math.random() * 18 })
  }
  if (!scored.length) return null
  scored.sort((a, b) => b.v - a.v)
  // 入门难度：前三选一，避免每局雷同也不会太强
  const pick = scored[Math.floor(Math.random() * Math.min(3, scored.length))]
  return { from: pick.move.from, to: pick.move.to, promo: 'q' }
}
