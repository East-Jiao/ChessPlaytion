import { GAMES } from '../games/registry.js'
import { position, solved, unpack } from './position.js'
import xiangqi from './xiangqi.json' with {type:'json'}
import chess from './chess.json' with {type:'json'}
import go from './go.json' with {type:'json'}

export const packs = {xiangqi,chess,go}
export const puzzleKeys = Object.keys(packs)

export function objective(key,limit) {
  if (key==='go') return '黑先 · '+limit+' 手内提掉标记白棋'
  return (key==='xiangqi'?'红':'白')+'先 · '+limit+' 步内将死对方'
}

export function initial(key,index) {
  const puzzle=packs[key][index]
  return {...position(key,puzzle), paths:puzzle.lines}
}

function matches(move,action) {
  const m=unpack(move)
  return m.at!==undefined ? action.at===m.at :
    action.from===m.from && action.to===m.to && m.promo===action.promo
}

// 分支跟随当前盘面，悔棋时一起恢复。走法和通关条件仍由实际棋局验证。
export function step(key,index,state,action) {
  const puzzle=packs[key][index]
  const engine=GAMES[key].engine
  const paths=state.paths.filter(line=>line.length && matches(line[0],action))
  const result=engine.applyAction(state,action)
  if (!result.ok) return result
  const next=result.state
  if (!paths.length) {
    const error=key==='go' ? '白棋仍有逃路，请换个落点' :
      next.statusText ? '对方还能化解，再试一种将法' : '这一步没有将军，请再试一次'
    return {ok:false,error}
  }
  const completed=state.turn===1 && solved(key,puzzle,next)
  if (completed) return {ok:true,state:{...next,over:true,winner:1,paths:[],resultText:'挑战成功'}}
  return {ok:true,state:{...next,paths:paths.map(line=>line.slice(1))}}
}

export function suggestion(key,state) {
  const action=unpack(state.paths[0][0])
  const {state:next}=GAMES[key].engine.applyAction(state,action)
  const promotion={q:'后',r:'车',b:'象',n:'马'}[action.promo]
  return {...action,label:next.moves.at(-1)+(promotion?' · 升变为'+promotion:'')}
}
