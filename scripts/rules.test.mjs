import test from 'node:test'
import assert from 'node:assert/strict'
import { GAMES } from '../src/games/registry.js'
import { AI, LEVELS } from '../src/games/ai.js'

const { chess: {engine: c}, xiangqi: {engine: x}, go: {engine: g}, gomoku: {engine: m} } = GAMES
function play(engine, s, ...actions) {
  for (const action of actions) {
    const result = engine.applyAction(s, action)
    assert.ok(result.ok, result.error)
    s = result.state
  }
  return s
}

test('国象与象棋开局逐层合法走法计数', () => {
  function count(e, s, depth) {
    const moves = e.allLegalMoves(s)
    return depth === 1 ? moves.length : moves.reduce((n, a) => n + count(e, play(e,s,a), depth-1), 0)
  }
  assert.equal(count(c,c.createState(),3), 8902)
  assert.equal(count(x,x.createState(),2), 1920)
  assert.equal(play(x,x.createState(),{from:54,to:45},{from:27,to:36}).moves[1], '卒1进1')
})
test('国象升变只有四种选择，不能凭空制造王', () => {
  const s = c.createState()
  s.board.fill(null)
  s.board[60]='wK'
  s.board[4]='bK'
  s.board[8]='wP'
  assert.equal(c.allLegalMoves(s).filter(a=>a.from===8).length,4)
  assert.ok(!c.applyAction(s,{from:8,to:0,promo:'k'}).ok)
  assert.equal(play(c,s,{from:8,to:0,promo:'n'}).board[0], 'wN')
})
test('国象无法吃过路兵时双推后的局面应计入重复', () => {
  const loop = [[6,21],[62,45],[21,6],[45,62]].map(([from,to])=>({from,to}))
  assert.ok(play(c,c.createState(),{from:52,to:36},...loop,...loop).over)
})
test('围棋整块切换、取消确认、恢复落子及双确认结算', () => {
  const pass = {pass:true}, confirm = {confirm:true}
  const s = play(g,g.createState({size:9}),{at:0},{at:80},{at:1},pass,pass)
  assert.ok(!g.applyAction(s,{mark:-1}).ok)
  assert.equal(play(g,s,{mark:0},{mark:1}).dead.length,0)
  const a = play(g,s,confirm)
  assert.ok(!a.over && a.turn !== s.turn)
  assert.equal(play(g,a,{mark:1}).confirmed,false)
  assert.equal(play(g,a,{resume:true}).turn,s.turn)
  assert.ok(play(g,a,confirm).over)
  assert.ok(AI.go.pickMove(a).confirm)
})
test('五子棋四向连线、边界与三档AI封堵', () => {
  for (const step of [1,15,14,16]) {
    const s = m.createState()
    for (let i=0;i<4;i++) s.board[7+step*i]=1
    assert.equal(play(m,s,{at:7+4*step}).winner,1)
  }
  const s=m.createState()
  s.board.fill(1,12,16)
  assert.ok(!play(m,s,{at:16}).over)
  s.board.fill(0)
  s.board.fill(2,0,4)
  for (const {key} of LEVELS) assert.equal(AI.gomoku.pickMove(s,key).at,4)
})
test('拒绝字符串坐标', () => {
  for (const e of [c,x,g,m]) assert.ok(!e.applyAction(e.createState(),{from:'54',to:45,at:'2'}).ok)
})
