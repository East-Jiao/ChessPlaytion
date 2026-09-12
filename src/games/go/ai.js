// 围棋 AI（启发式四档）：提子 > 救叫吃 > 叫吃对方 > 自撞气惩罚 > 线位优劣。
// 简单：大幅随机、偶尔无视吃子；普通：原启发式；困难：抑制随机 + 防自撞气；
// 无法战胜：困难基础上加一层「对方最强回应」反算（防被立即提回）。
import * as engine from './engine.js'

function neighbors(size, i) {
  const x = i % size, y = (i / size) | 0
  const out = []
  if (x > 0) out.push(i - 1)
  if (x < size - 1) out.push(i + 1)
  if (y > 0) out.push(i - size)
  if (y < size - 1) out.push(i + size)
  return out
}

function chainLibs(board, size, at) {
  const color = board[at]
  const seen = new Set([at])
  const stack = [at]
  const libs = new Set()
  while (stack.length) {
    const cur = stack.pop()
    for (const nb of neighbors(size, cur)) {
      if (board[nb] === 0) libs.add(nb)
      else if (board[nb] === color && !seen.has(nb)) { seen.add(nb); stack.push(nb) }
    }
  }
  return { stones: seen, libs: libs.size }
}

export function pickMove(state, level = 'normal') {
  if (state.over || state.phase !== 'play') return null
  const { size, board, turn } = state
  const me = turn
  const beforeCaps = state.captures[me]
  const edgeDist = i => {
    const x = i % size, y = (i / size) | 0
    return Math.min(x, y, size - 1 - x, size - 1 - y)
  }

  const noiseAmp = { easy: 9, normal: 2.2, hard: 0.7, master: 0.35 }[level] ?? 2.2

  let best = -1e9, bestAt = -1
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== 0) continue
    const r = engine.applyAction(state, { at: i })
    if (!r.ok) continue
    let v = (r.state.captures[me] - beforeCaps) * 14 // 提子

    // 救自己的叫吃块：相邻己块落子前 1 气、落子后 ≥2 气
    for (const nb of neighbors(size, i)) {
      if (board[nb] === me) {
        const c = chainLibs(board, size, nb)
        if (c.libs === 1) {
          const after = chainLibs(r.state.board, size, i)
          if (after.libs >= 2) v += 9
        }
      }
      // 叫吃对方块（落子后对方 1 气）
      if (board[nb] !== 0 && board[nb] !== me) {
        const after = chainLibs(r.state.board, size, nb)
        if (after.libs === 1) v += 5
      }
    }
    // 线位：二线 3、三线 3、四线 2，一线惩罚
    const d = edgeDist(i)
    v += d === 0 ? -4 : d === 1 ? 0.5 : d === 2 ? 3 : d === 3 ? 3 : 1.5
    // 与任意棋子相邻 +1（保持接触战），中心微加
    if (neighbors(size, i).some(nb => board[nb] !== 0)) v += 1

    if (level === 'hard' || level === 'master') {
      // 落子后自身块只剩 1 气（自撞气/送吃）重罚
      const own = chainLibs(r.state.board, size, i)
      if (own.libs === 1) v -= 8
      // 大飞孤子（周围空旷且远离己方）轻微惩罚，鼓励紧凑
      if (!neighbors(size, i).some(nb => board[nb] !== 0)) v -= 1.2
    }
    if (level === 'master') {
      // 一层反算：对方最佳回应（提掉我刚下的块 / 提其他块）会损失多少
      let foeGain = 0
      const beforeFoe = r.state.captures[me === 1 ? 2 : 1]
      for (const j of neighbors(size, i).concat([i])) {
        if (r.state.board[j] === 0) continue
        const rr = engine.applyAction(r.state, { at: j })
        if (!rr.ok) continue
        const g = (rr.state.captures[me === 1 ? 2 : 1] - beforeFoe) * 11
        if (g > foeGain) foeGain = g
      }
      v -= foeGain * 0.8
    }

    v += Math.random() * noiseAmp
    if (v > best) { best = v; bestAt = i }
  }
  // 没有值得落子的点（收官已尽）→ 停着
  const threshold = level === 'easy' ? 0.8 : level === 'normal' ? 1.2 : 1.6
  if (bestAt < 0 || best < threshold) return { pass: true }
  return { at: bestAt }
}
