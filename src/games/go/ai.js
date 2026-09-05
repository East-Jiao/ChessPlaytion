// 围棋 AI（入门）：提子 > 救叫吃 > 叫吃对方 > 线位优劣，分数过低则停着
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

export function pickMove(state) {
  if (state.over || state.phase !== 'play') return null
  const { size, board, turn } = state
  const me = turn
  const beforeCaps = state.captures[me]
  const edgeDist = i => {
    const x = i % size, y = (i / size) | 0
    return Math.min(x, y, size - 1 - x, size - 1 - y)
  }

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
    v += Math.random() * 2.2
    if (v > best) { best = v; bestAt = i }
  }
  // 没有值得落子的点（收官已尽）→ 停着
  if (bestAt < 0 || best < 1.2) return { pass: true }
  return { at: bestAt }
}
