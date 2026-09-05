// 五子棋 AI（入门）：候选点按「自己连线价值 × 1.05 + 拦截对方价值」打分，带少量随机
const SIZE = 15
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]]

/** 假设在 at 落 p 子，评估该点四方向的最大威胁分 */
function pointScore(board, at, p) {
  const x = at % SIZE, y = (at / SIZE) | 0
  let best = 0
  for (const [dx, dy] of DIRS) {
    let c1 = 0, c2 = 0, open1 = 0, open2 = 0
    let nx = x + dx, ny = y + dy
    while (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && board[ny * SIZE + nx] === p) { c1++; nx += dx; ny += dy }
    if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && board[ny * SIZE + nx] === 0) open1 = 1
    nx = x - dx; ny = y - dy
    while (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && board[ny * SIZE + nx] === p) { c2++; nx -= dx; ny -= dy }
    if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && board[ny * SIZE + nx] === 0) open2 = 1
    const len = 1 + c1 + c2
    const open = open1 + open2
    let v
    if (len >= 5) v = 1e6
    else if (len === 4) v = open === 2 ? 5e4 : open === 1 ? 8e3 : 0
    else if (len === 3) v = open === 2 ? 3e3 : open === 1 ? 500 : 0
    else if (len === 2) v = open === 2 ? 300 : open === 1 ? 60 : 0
    else v = open === 2 ? 20 : 4
    if (v > best) best = v
  }
  return best
}

export function pickMove(state) {
  const { board, turn } = state
  if (state.over) return null
  const foe = turn === 1 ? 2 : 1
  const hasStone = board.some(v => v !== 0)
  if (!hasStone) return { at: 7 * SIZE + 7 }

  // 候选：已有棋子 2 格范围内的空点
  const cand = new Set()
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 0) continue
    const x = i % SIZE, y = (i / SIZE) | 0
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy
        if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && board[ny * SIZE + nx] === 0) cand.add(ny * SIZE + nx)
      }
    }
  }

  let best = -1, bestAt = -1
  for (const at of cand) {
    const s = pointScore(board, at, turn) * 1.05 // 进攻略优先
    const o = pointScore(board, at, foe)         // 拦截
    const v = s + o + Math.random() * 30
    if (v > best) { best = v; bestAt = at }
  }
  return bestAt >= 0 ? { at: bestAt } : null
}
