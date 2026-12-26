// 国际象棋引擎。棋子用 'wP'/'bQ' 字符串表示；idx = y*8+x，(0,0)=a8（黑方底线）。
// 玩家 1 = 白（先行），2 = 黑。

const FILES = 'abcdefgh'

export function createState() {
  const board = new Array(64).fill(null)
  const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']
  for (let x = 0; x < 8; x++) {
    board[0 * 8 + x] = 'b' + back[x]
    board[1 * 8 + x] = 'bP'
    board[6 * 8 + x] = 'wP'
    board[7 * 8 + x] = 'w' + back[x]
  }
  return {
    board,
    turn: 1,
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    ep: -1, // 可被吃过路兵的目标格
    halfmove: 0,
    fullmove: 1,
    captured: { 1: [], 2: [] }, // 各方吃掉的子
    moves: [], // SAN 记谱
    over: false,
    winner: 0,
    resultText: '',
    statusText: '',
    posCounts: { [positionKey(board, 1, { wK: true, wQ: true, bK: true, bQ: true }, -1)]: 1 },
  }
}

const xy = i => [i % 8, (i / 8) | 0]
const inB = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8
const other = p => (p === 1 ? 2 : 1)
const sideOf = p => (p === 1 ? 'w' : 'b')

const KNIGHT_D = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
const KING_D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
const ROOK_D = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const BISH_D = [[1, 1], [1, -1], [-1, 1], [-1, -1]]

export function positionKey(board, turn, castling, ep) {
  const cast = (castling.wK ? 'K' : '') + (castling.wQ ? 'Q' : '') + (castling.bK ? 'k' : '') + (castling.bQ ? 'q' : '')
  const epf = ep >= 0 ? FILES[ep % 8] + (((ep / 8) | 0) + 1) : '-'
  return board.map(p => p ?? '.').join(',') + `|${turn}|${cast}|${epf}`
}

/** 格子是否被 by 方攻击 */
function attacked(board, i, by) {
  const [x, y] = xy(i)
  const s = by === 1 ? 'w' : 'b'
  // 兵
  const pdir = by === 1 ? 1 : -1 // 白兵在下方向上攻击（y-1）→ 这里反向找攻击者
  for (const dx of [-1, 1]) {
    const ax = x + dx, ay = y + pdir
    if (inB(ax, ay) && board[ay * 8 + ax] === s + 'P') return true
  }
  // 马
  for (const [dx, dy] of KNIGHT_D) {
    const ax = x + dx, ay = y + dy
    if (inB(ax, ay) && board[ay * 8 + ax] === s + 'N') return true
  }
  // 王
  for (const [dx, dy] of KING_D) {
    const ax = x + dx, ay = y + dy
    if (inB(ax, ay) && board[ay * 8 + ax] === s + 'K') return true
  }
  // 滑子：车/后
  for (const [dx, dy] of ROOK_D) {
    let ax = x + dx, ay = y + dy
    while (inB(ax, ay)) {
      const p = board[ay * 8 + ax]
      if (p) { if (p === s + 'R' || p === s + 'Q') return true; break }
      ax += dx; ay += dy
    }
  }
  // 滑子：象/后
  for (const [dx, dy] of BISH_D) {
    let ax = x + dx, ay = y + dy
    while (inB(ax, ay)) {
      const p = board[ay * 8 + ax]
      if (p) { if (p === s + 'B' || p === s + 'Q') return true; break }
      ax += dx; ay += dy
    }
  }
  return false
}

function kingIdx(board, side) {
  const k = side + 'K'
  for (let i = 0; i < 64; i++) if (board[i] === k) return i
  return -1
}

function inCheck(board, side) {
  const k = kingIdx(board, side)
  return k >= 0 && attacked(board, k, other(playerOf(side)))
}

export function checked(state, player) {
  return inCheck(state.board, sideOf(player))
}

export function givesCheck(state, move) {
  return inCheck(makeMove(state, move, move.promo).board, sideOf(other(state.turn)))
}

/** 生成 i 处棋子的伪合法走法（不含送王检查） */
function pseudoMoves(state, i) {
  const { board } = state
  const p = board[i]
  if (!p) return []
  const side = p[0], t = p[1]
  const [x, y] = xy(i)
  const out = []
  const push = (tx, ty, flag) => {
    const j = ty * 8 + tx
    const target = board[j]
    if (target && target[0] === side) return
    out.push({ from: i, to: j, capture: !!target || flag === 'ep', flag: flag ?? (target ? 'x' : '') })
  }
  const slide = dirs => {
    for (const [dx, dy] of dirs) {
      let ax = x + dx, ay = y + dy
      while (inB(ax, ay)) {
        const j = ay * 8 + ax
        const target = board[j]
        if (!target) out.push({ from: i, to: j, capture: false, flag: '' })
        else { if (target[0] !== side) out.push({ from: i, to: j, capture: true, flag: 'x' }); break }
        ax += dx; ay += dy
      }
    }
  }
  if (t === 'P') {
    const dir = side === 'w' ? -1 : 1
    const fy = y + dir
    const promo = fy === 0 || fy === 7
    if (inB(x, fy) && !board[fy * 8 + x]) {
      out.push({ from: i, to: fy * 8 + x, capture: false, flag: promo ? 'promo' : '' })
      const start = side === 'w' ? 6 : 1
      if (y === start && !board[(y + 2 * dir) * 8 + x]) out.push({ from: i, to: (y + 2 * dir) * 8 + x, capture: false, flag: 'double' })
    }
    for (const dx of [-1, 1]) {
      const tx = x + dx
      if (!inB(tx, fy)) continue
      const j = fy * 8 + tx
      const target = board[j]
      if (target && target[0] !== side) out.push({ from: i, to: j, capture: true, flag: promo ? 'promo' : 'x' })
      else if (!target && j === state.ep) out.push({ from: i, to: j, capture: true, flag: 'ep' })
    }
  } else if (t === 'N') {
    for (const [dx, dy] of KNIGHT_D) { const ax = x + dx, ay = y + dy; if (inB(ax, ay)) push(ax, ay) }
  } else if (t === 'K') {
    for (const [dx, dy] of KING_D) { const ax = x + dx, ay = y + dy; if (inB(ax, ay)) push(ax, ay) }
    // 王车易位
    const home = side === 'w' ? 7 : 0
    if (i === home * 8 + 4 && !attacked(board, i, other(playerOf(side)))) {
      if (state.castling[side + 'K'] && !board[home * 8 + 5] && !board[home * 8 + 6]
        && board[home * 8 + 7] === side + 'R'
        && !attacked(board, home * 8 + 5, other(playerOf(side)))
        && !attacked(board, home * 8 + 6, other(playerOf(side))))
        out.push({ from: i, to: home * 8 + 6, capture: false, flag: 'castleK' })
      if (state.castling[side + 'Q'] && !board[home * 8 + 3] && !board[home * 8 + 2] && !board[home * 8 + 1]
        && board[home * 8 + 0] === side + 'R'
        && !attacked(board, home * 8 + 3, other(playerOf(side)))
        && !attacked(board, home * 8 + 2, other(playerOf(side))))
        out.push({ from: i, to: home * 8 + 2, capture: false, flag: 'castleQ' })
    }
  } else if (t === 'R') slide(ROOK_D)
  else if (t === 'B') slide(BISH_D)
  else if (t === 'Q') slide([...ROOK_D, ...BISH_D])
  return out
}

function playerOf(side) { return side === 'w' ? 1 : 2 }

/** 把走法套到棋盘上（不做合法性检查），返回新 board 与辅助信息 */
function makeMove(state, move, promo) {
  const board = state.board.slice()
  const p = board[move.from]
  const side = p[0]
  const info = { capturedPiece: null, capturedAt: -1 }
  board[move.from] = null
  if (move.flag === 'ep') {
    // 过路兵：被吃的兵与起始格同行、与目标格同列
    const capIdx = ((move.from / 8) | 0) * 8 + (move.to % 8)
    info.capturedPiece = board[capIdx]
    info.capturedAt = capIdx
    board[capIdx] = null
  } else if (board[move.to]) {
    info.capturedPiece = board[move.to]
    info.capturedAt = move.to
  }
  board[move.to] = p[1] === 'P' && promo ? side + promo.toUpperCase() : p
  if (move.flag === 'castleK') {
    const home = side === 'w' ? 7 : 0
    board[home * 8 + 5] = board[home * 8 + 7]; board[home * 8 + 7] = null
  }
  if (move.flag === 'castleQ') {
    const home = side === 'w' ? 7 : 0
    board[home * 8 + 3] = board[home * 8 + 0]; board[home * 8 + 0] = null
  }
  return { board, info, piece: p, side }
}

/** 某方全部合法走法 */
export function allLegalMoves(state, player = state.turn) {
  const side = sideOf(player)
  const out = []
  for (let i = 0; i < 64; i++) {
    const p = state.board[i]
    if (!p || p[0] !== side) continue
    for (const m of pseudoMoves(state, i)) {
      if (!legalAfter(state, m, m.flag === 'promo' ? 'q' : undefined, player)) continue
      if (m.flag === 'promo') {
        for (const promo of ['q', 'r', 'b', 'n']) out.push({ ...m, promo })
      } else out.push(m)
    }
  }
  return out
}

function legalAfter(state, move, promo, player) {
  const side = sideOf(player)
  const { board } = makeMove(state, move, promo)
  const k = kingIdx(board, side)
  if (k < 0) return false
  if (attacked(board, k, other(player))) return false
  return true
}

/** UI：某棋子的合法落点 */
export function legalMovesFrom(state, from) {
  const p = state.board[from]
  if (!p || state.over || playerOf(p[0]) !== state.turn) return []
  const player = playerOf(p[0])
  return pseudoMoves(state, from).filter(m => legalAfter(state, m, m.flag === 'promo' ? 'q' : undefined, player))
}

export function serverTurn(state) { return state.turn }

const PIECE_LETTER = { K: 'K', Q: 'Q', R: 'R', B: 'B', N: 'N', P: '' }
const PROMO_LETTER = { q: 'Q', r: 'R', b: 'B', n: 'N' }
const sqName = i => FILES[i % 8] + (8 - ((i / 8) | 0))

function sanFor(state, move, promo) {
  const p = state.board[move.from]
  const t = p[1]
  if (move.flag === 'castleK') return 'O-O'
  if (move.flag === 'castleQ') return 'O-O-O'
  let san = ''
  if (t === 'P') {
    san = move.capture ? FILES[move.from % 8] + 'x' + sqName(move.to) : sqName(move.to)
    if (move.flag === 'promo' || promo) san += '=' + PROMO_LETTER[promo ?? 'q']
  } else {
    // 同型棋子消歧
    const rivals = allLegalMoves(state, state.turn).filter(m =>
      m.to === move.to && m.from !== move.from && state.board[m.from] === p)
    let dis = ''
    if (rivals.length) {
      const sameFile = rivals.some(m => m.from % 8 === move.from % 8)
      const sameRank = rivals.some(m => ((m.from / 8) | 0) === ((move.from / 8) | 0))
      dis = !sameFile ? FILES[move.from % 8] : !sameRank ? String(8 - ((move.from / 8) | 0)) : sqName(move.from)
    }
    san = PIECE_LETTER[t] + dis + (move.capture ? 'x' : '') + sqName(move.to)
  }
  return san
}

function insufficient(board) {
  const minors = []
  const colors = new Set()
  for (const [i, p] of board.entries()) {
    if (p?.[1] === 'B') colors.add((i + (i >> 3)) % 2)
    if (!p) continue
    if (p[1] === 'K') continue
    if (p[1] === 'N' || p[1] === 'B') minors.push(p)
    else return false
  }
  return minors.length <= 1 || (colors.size === 1 && minors.every(p => p[1] === 'B'))
}

/** 走子：move = { from, to, promo? } */
export function applyAction(state, action) {
  if (action.resign) {
    if (state.over) return { ok: false, error: '对局已结束' }
    const loser = state.turn
    return { ok: true, state: { ...state, over: true, winner: loser === 1 ? 2 : 1, resultText: `${loser === 1 ? '白' : '黑'}方认输`, statusText: '' } }
  }
  if (state.over) return { ok: false, error: '对局已结束' }

  const { from, to } = action
  if (!Number.isInteger(from) || !Number.isInteger(to)) return { ok: false, error: '坐标无效' }
  const p = state.board[from]
  if (!p) return { ok: false, error: '起始格没有棋子' }
  const player = state.turn
  if (playerOf(p[0]) !== player) return { ok: false, error: '不能移动对方的棋子' }
  const pseudo = pseudoMoves(state, from).find(m => m.to === to)
  if (!pseudo) return { ok: false, error: '该棋子无法走到此格' }
  const isPromo = p[1] === 'P' && (((to / 8) | 0) === 0 || ((to / 8) | 0) === 7)
  // 非升变行忽略调用方误传的 promo
  const promo = isPromo ? (action.promo ?? 'q') : undefined
  if (isPromo && !['q', 'r', 'b', 'n'].includes(promo)) return { ok: false, error: '升变棋子无效' }
  if (!legalAfter(state, pseudo, promo, player)) return { ok: false, error: '走后会被将军，不能走' }

  const san0 = sanFor(state, pseudo, promo)
  const { board, info, piece, side } = makeMove(state, pseudo, promo)
  const captured = { ...state.captured }
  if (info.capturedPiece) captured[player] = [...captured[player], info.capturedPiece]

  // 易位权更新
  const castling = { ...state.castling }
  if (piece[1] === 'K') { castling[side + 'K'] = false; castling[side + 'Q'] = false }
  const touch = (i) => {
    if (i === 0) castling.bQ = false
    if (i === 7) castling.bK = false
    if (i === 56) castling.wQ = false
    if (i === 63) castling.wK = false
  }
  touch(from); touch(to)

  // 过路兵目标格
  let ep = -1
  if (pseudo.flag === 'double') ep = (from + to) / 2 | 0

  const nextTurn = other(player)
  const enemyInCheck = inCheck(board, sideOf(nextTurn))
  const replyMoves = allLegalMoves({ board, turn: nextTurn, castling, ep }, nextTurn)
  const san = san0 + (enemyInCheck ? (replyMoves.length === 0 ? '#' : '+') : '')

  const moves = [...state.moves, san]
  const halfmove = (piece[1] === 'P' || info.capturedPiece) ? 0 : state.halfmove + 1
  const fullmove = player === 2 ? state.fullmove + 1 : state.fullmove

  let next = {
    ...state,
    board, castling, ep, halfmove, fullmove,
    captured, moves,
    turn: nextTurn,
    lastMove: { from, to },
    lastCaptures: info.capturedPiece ? [info.capturedAt] : [],
    statusText: enemyInCheck ? (replyMoves.length === 0 ? '将死' : '将军') : '',
  }

  // 终局判定
  if (replyMoves.length === 0) {
    if (enemyInCheck) {
      next = { ...next, over: true, winner: player, resultText: `${player === 1 ? '白' : '黑'}方将死对方，获胜`, statusText: '将死' }
    } else {
      next = { ...next, over: true, winner: 0, resultText: '逼和（无子可动）', statusText: '' }
    }
  } else if (insufficient(board)) {
    next = { ...next, over: true, winner: 0, resultText: '子力不足，和棋', statusText: '' }
  } else if (halfmove >= 100) {
    next = { ...next, over: true, winner: 0, resultText: '五十回合无吃子无进兵，和棋', statusText: '' }
  } else {
    const key = positionKey(board, nextTurn, castling, replyMoves.some(m => m.flag === 'ep') ? ep : -1)
    const counts = { ...state.posCounts, [key]: (state.posCounts[key] ?? 0) + 1 }
    next = { ...next, posCounts: counts }
    if (counts[key] >= 3) next = { ...next, over: true, winner: 0, resultText: '三次重复局面，和棋', statusText: '' }
  }
  return { ok: true, state: next }
}
