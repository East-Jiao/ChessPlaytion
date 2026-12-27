import { GAMES } from '../games/registry.js'

// 题库只存非空格。国际象棋题不设王车易位权和过路兵。
export function position(key, puzzle) {
  const engine = GAMES[key].engine
  const state = engine.createState({size:9})
  state.board.fill(key==='go' ? 0 : null)
  for (const [piece, squares] of Object.entries(puzzle.pieces)) {
    for (const square of squares) {
      if (!Number.isInteger(square) || square<0 || square>=state.board.length || state.board[square])
        throw Error('题面存在无效坐标或叠子')
      state.board[square] = key==='go' ? Number(piece) : piece
    }
  }
  if (key==='chess') {
    state.castling = {wK:false,wQ:false,bK:false,bQ:false}
    state.posCounts = {[engine.positionKey(state.board,1,state.castling,-1)]:1}
  }
  if (key==='go') state.hashes = [state.board.join('')]
  return state
}

export function unpack(move) {
  if (typeof move === 'number') return move === -1 ? {pass:true} : {at:move}
  const [from,to,promo] = move
  return {from,to,promo}
}

export function solved(key, puzzle, state) {
  return key==='go' ? state.board[puzzle.target] !== 2
    : state.over && state.winner===1 && !!state.statusText
}
