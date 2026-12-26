import { GAMES } from '../src/games/registry.js'
import { solved } from '../src/puzzles/position.js'

function pack(m) {
  if (m.pass) return -1
  if (m.at !== undefined) return m.at
  return m.promo ? [m.from,m.to,m.promo] : [m.from,m.to]
}

function* actions(key, puzzle, state) {
  const e = GAMES[key].engine
  if (key !== 'go') {
    for (const move of e.allLegalMoves(state)) {
      if (state.turn===2 || e.givesCheck(state,move)) yield move
    }
  } else {
    const group = e.chainOf(state.board,state.size,puzzle.target)
    // 连续打吃要求每一手都收紧目标。两气以上的白块必须先占它的气。
    if (state.turn===1) {
      if (group.libs <= 2) for (const at of group.liberties) yield {at}
    } else {
      // 先试长出，然后枚举反提、倒扑、脱先等所有合法应手。
      for (const at of group.liberties) yield {at}
      for(let at=0; at<state.board.length; at++)
        if (!state.board[at] && !group.liberties.has(at)) yield {at}
      yield {pass:true}
    }
  }
}

// 对进攻方取最快解，对防守方取最长抵抗。只有所有防守分支都能被击破才入选。
// 导出实际游玩时的最强防线，保留同样有效的进攻选择。
export function solve(key,puzzle,state,remaining) {
  const e=GAMES[key].engine
  const attack=state.turn===1
  let best=attack ? Infinity : -1
  let lines=[]
  for (const move of actions(key,puzzle,state)) {
    const r=e.applyAction(state,move)
    if (!r.ok) continue
    const s=r.state
    let continuations=[]
    if (attack && solved(key,puzzle,s)) continuations=[[]]
    else if (!s.over && (!attack || remaining>1)) {
      if (key==='go' && attack && e.chainOf(s.board,s.size,puzzle.target).libs!==1) continue
      continuations=solve(key,puzzle,s,remaining-Number(attack))
    }
    if (!continuations.length) {
      if (!attack) return []
      continue
    }
    const length=continuations[0].length+1
    if (attack ? length>best : length<=best) continue
    if (length!==best) lines=[]
    best=length
    for (const tail of continuations) lines.push([pack(move),...tail])
    if (attack && key==='go' && length===1) break
  }
  return lines
}
