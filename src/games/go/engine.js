// 围棋引擎（中国规则：数子法，贴 7.5 目；全局同形禁止=superko；双停着进入数子阶段）
// 坐标：idx = y * size + x，(0,0) 为左上角。

const LETTERS = 'ABCDEFGHJKLMNOPQRST' // 棋谱列名（跳过 I）
function coordName(at, size) {
  const x = at % size, y = (at / size) | 0
  return `${LETTERS[x]}${size - y}`
}

export function createState(options = {}) {
  const size = options.size === 9 || options.size === 13 ? options.size : 19
  const n = size * size
  return {
    size,
    board: new Array(n).fill(0), // 0 空 1 黑 2 白
    turn: 1,
    captures: { 1: 0, 2: 0 },
    passes: 0,
    phase: 'play', // play → mark（数子标注）→ done
    over: false,
    winner: 0,
    resultText: '',
    lastMove: -1,
    lastCaptures: [],
    hashes: [key(new Array(n).fill(0))], // 全局同形检查（局面历史）
    dead: [], // 数子阶段标记为死棋的点位
    komi: 7.5,
    moves: [], // 记谱字符串，如「黑 Q16」「白 停着」
  }
}

function key(board) { return board.join('') }

function neighbors(size, i) {
  const x = i % size, y = (i / size) | 0
  const out = []
  if (x > 0) out.push(i - 1)
  if (x < size - 1) out.push(i + 1)
  if (y > 0) out.push(i - size)
  if (y < size - 1) out.push(i + size)
  return out
}

/** 同色连通块与气；deadSet 中的子视为已提走（数子阶段用） */
function chainOf(board, size, at, deadSet) {
  const color = board[at]
  const seen = new Set([at])
  const stack = [at]
  const libs = new Set()
  while (stack.length) {
    const cur = stack.pop()
    for (const nb of neighbors(size, cur)) {
      const v = deadSet?.has(nb) ? 0 : board[nb]
      if (v === 0) libs.add(nb)
      else if (v === color && !seen.has(nb)) { seen.add(nb); stack.push(nb) }
    }
  }
  return { stones: [...seen], libs: libs.size }
}

/** 落子/停着/标死子/确认数子 */
export function applyAction(state, action) {
  if (action.resign) {
    if (state.over) return { ok: false, error: '对局已结束' }
    const loser = state.turn
    return { ok: true, state: { ...state, over: true, winner: loser === 1 ? 2 : 1, resultText: `${loser === 1 ? '黑' : '白'}方认输`, phase: 'done' } }
  }
  if (state.over) return { ok: false, error: '对局已结束' }

  if (state.phase === 'play') {
    if (action.pass) {
      const s = {
        ...state,
        passes: state.passes + 1,
        lastMove: -1,
        lastCaptures: [],
        moves: [...state.moves, `${state.turn === 1 ? '黑' : '白'} 停着`],
        turn: state.turn === 1 ? 2 : 1,
      }
      if (s.passes >= 2) {
        s.phase = 'mark'
        s.resultText = '双方停着：请点击棋子标记死棋，确认后计算'
      }
      return { ok: true, state: s }
    }
    return placeStone(state, action.at)
  }

  if (state.phase === 'mark') {
    if (action.mark !== undefined) {
      const at = action.mark
      if (state.board[at] === 0) return { ok: false, error: '请点击棋子标记' }
      const deadSet = new Set(state.dead)
      const chain = chainOf(state.board, state.size, at, deadSet)
      const has = deadSet.has(at)
      const dead = state.dead.filter(i => !chain.stones.includes(i))
      if (!has) dead.push(...chain.stones)
      return { ok: true, state: { ...state, dead } }
    }
    if (action.confirm) {
      const scored = score(state)
      return { ok: true, state: { ...state, phase: 'done', over: true, winner: scored.winner, resultText: scored.text } }
    }
    return { ok: false, error: '无效操作' }
  }

  return { ok: false, error: '对局已结束' }
}

function placeStone(state, at) {
  const size = state.size
  if (!(at >= 0 && at < size * size)) return { ok: false, error: '坐标越界' }
  if (state.board[at] !== 0) return { ok: false, error: '此处已有棋子' }
  const me = state.turn, foe = me === 1 ? 2 : 1
  const board = state.board.slice()
  board[at] = me

  // 提掉无气的相邻敌块
  const captured = []
  for (const nb of neighbors(size, at)) {
    if (board[nb] === foe) {
      const chain = chainOf(board, size, nb)
      if (chain.libs === 0) {
        for (const s of chain.stones) { board[s] = 0; captured.push(s) }
      }
    }
  }
  // 自杀检查
  const own = chainOf(board, size, at)
  if (own.libs === 0) return { ok: false, error: '禁着点：落子后无气（自杀）' }
  // 全局同形（superko）
  const h = key(board)
  if (state.hashes.includes(h)) return { ok: false, error: '禁着点：全局同形（打劫）' }

  const captures = { ...state.captures, [me]: state.captures[me] + captured.length }
  return {
    ok: true,
    state: {
      ...state,
      board,
      captures,
      hashes: [...state.hashes, h],
      passes: 0,
      lastMove: at,
      lastCaptures: captured,
      moves: [...state.moves, `${me === 1 ? '黑' : '白'} ${coordName(at, size)}`],
      turn: foe,
    },
  }
}

/** 中国规则数子：活子 + 只被一方包围的空点；贴 7.5 目 */
export function score(state) {
  const size = state.size
  const deadSet = new Set(state.dead)
  const board = state.board.map((v, i) => (deadSet.has(i) ? 0 : v))
  let black = 0, white = state.komi
  const seen = new Set()
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 1) black++
    else if (board[i] === 2) white++
    else if (!seen.has(i)) {
      // 洪泛空区域
      const region = []
      const stack = [i]
      seen.add(i)
      const borders = new Set()
      while (stack.length) {
        const cur = stack.pop()
        region.push(cur)
        for (const nb of neighbors(size, cur)) {
          if (board[nb] === 0) {
            if (!seen.has(nb)) { seen.add(nb); stack.push(nb) }
          } else borders.add(board[nb])
        }
      }
      if (borders.size === 1) {
        if (borders.has(1)) black += region.length
        else white += region.length
      }
      // 双方都贴边 = 公气，不计分
    }
  }
  const delta = black - white
  return delta > 0
    ? { winner: 1, text: `黑胜 ${fmt(delta)} 目（黑 ${fmt(black)} : 白 ${fmt(white)}）` }
    : { winner: delta < 0 ? 2 : 0, text: delta === 0 ? '和棋' : `白胜 ${fmt(-delta)} 目（黑 ${fmt(black)} : 白 ${fmt(white)}）` }
}

const fmt = n => Number.isInteger(n) ? String(n) : n.toFixed(1)

export function serverTurn(state) { return state.turn }

/** UI：数子阶段的地盘标注图（0 非空点/未定，1 黑地，2 白地，3 公气） */
export function territoryMap(state) {
  const size = state.size
  const deadSet = new Set(state.dead)
  const board = state.board.map((v, i) => (deadSet.has(i) ? 0 : v))
  const map = new Array(board.length).fill(0)
  const seen = new Set()
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== 0 || seen.has(i)) continue
    const region = []
    const stack = [i]
    seen.add(i)
    const borders = new Set()
    while (stack.length) {
      const cur = stack.pop()
      region.push(cur)
      for (const nb of neighbors(size, cur)) {
        if (board[nb] === 0) {
          if (!seen.has(nb)) { seen.add(nb); stack.push(nb) }
        } else borders.add(board[nb])
      }
    }
    const owner = borders.size === 1 ? [...borders][0] : 3
    for (const p of region) map[p] = owner
  }
  return map
}

/** UI：实时形势（数子阶段展示） */
export function liveScore(state) { return score(state) }
