import { applyAction, legalPlanes, ring, route, FINISH } from './engine.js'

// 假设每个点数等概率，统计下一家能撞到目标的点数个数。
function exposure(state, seat, pos) {
  const tile = ring(state, seat, pos)
  if (tile === null || state.over || state.turn === seat) return 0
  let danger = 0
  for (let d = 1; d <= 6; d++) {
    if (state.planes[state.turn - 1].some(p => p < FINISH && (p >= 0 || d === 6) &&
      route(p, d).some(t => ring(state, state.turn, t) === tile))) danger++
  }
  return danger
}

export function pickMove(state, level = 'normal') {
  if (state.over) return null
  if (!state.dice) return { roll: true }
  const options = legalPlanes(state)
  if (level === 'easy') return { plane: options[Math.floor(Math.random() * options.length)] }
  const score = plane => {
    const { state: s } = applyAction(state, { plane })
    const { from, to } = s.lastMove
    if (s.over) return Infinity
    let value = to - from + (to === FINISH ? 50 : from === -1 ? 8 : 0) + s.lastCaptures.length * 12
    if (level === 'hard') {
      for (const hit of s.lastCaptures) value += hit.pos / 2
      for (const pos of s.planes[state.turn - 1]) value -= exposure(s, state.turn, pos) * (pos + 6) / 6
      if (to > 50 && from <= 50) value += 5
    }
    return value
  }
  return { plane: options.map(plane => ({ plane, value: score(plane) })).sort((a,b) => b.value - a.value)[0].plane }
}
