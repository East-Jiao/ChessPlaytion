// 五子棋引擎（15 路自由规则：任意方向五连即胜，无禁手）
export const SIZE = 15
export const CELLS = SIZE * SIZE

const LETTERS = 'ABCDEFGHJKLMNOPQRST' // 棋谱列名（跳过 I）
export function coordName(at, size = SIZE) {
  const x = at % size, y = (at / size) | 0
  return `${LETTERS[x]}${size - y}`
}

export function createState() {
  return {
    board: new Array(CELLS).fill(0), // 0 空 1 黑 2 白
    turn: 1, // 1 黑先行
    lastMove: -1,
    moves: [], // 记谱字符串，如「黑 H8」
    winLine: [],
    over: false,
    winner: 0, // 0 平局/未分胜负 1 黑 2 白
    resultText: '',
  }
}

const DIRS = [
  [1, 0], [0, 1], [1, 1], [1, -1],
]

function winLineAt(board, at, player) {
  const x = at % SIZE, y = (at / SIZE) | 0
  for (const [dx, dy] of DIRS) {
    const line = [at]
    for (const s of [1, -1]) {
      let nx = x + dx * s, ny = y + dy * s
      while (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && board[ny * SIZE + nx] === player) {
        line.push(ny * SIZE + nx)
        nx += dx * s; ny += dy * s
      }
    }
    if (line.length >= 5) return line
  }
  return null
}

/** 落子。move: { at } */
export function applyAction(state, move) {
  if (move.resign) {
    if (state.over) return { ok: false, error: '对局已结束' }
    const s = { ...state, over: true, winner: state.turn === 1 ? 2 : 1, resultText: `${state.turn === 1 ? '黑' : '白'}方认输` }
    return { ok: true, state: s }
  }
  if (state.over) return { ok: false, error: '对局已结束' }
  const at = move.at
  if (!Number.isInteger(at) || !(at >= 0 && at < CELLS) || state.board[at] !== 0) return { ok: false, error: '此处不能落子' }
  const board = state.board.slice()
  board[at] = state.turn
  const moves = [...state.moves, `${state.turn === 1 ? '黑' : '白'} ${coordName(at)}`]
  const winLine = winLineAt(board, at, state.turn)
  if (winLine) {
    return { ok: true, state: { ...state, board, moves, lastMove: at, winLine, turn: 3 - state.turn, over: true, winner: state.turn, resultText: `${state.turn === 1 ? '黑' : '白'}方五连胜` } }
  }
  if (moves.length >= CELLS) {
    return { ok: true, state: { ...state, board, moves, lastMove: at, over: true, winner: 0, resultText: '棋盘已满，平局' } }
  }
  return { ok: true, state: { ...state, board, moves, lastMove: at, turn: state.turn === 1 ? 2 : 1 } }
}

/** UI：某方下一手是否合法（用于悬停提示） */
export function isLegalPoint(state, at) {
  return !state.over && at >= 0 && at < CELLS && state.board[at] === 0
}

export function serverTurn(state) { return state.turn }
