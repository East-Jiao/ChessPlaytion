import test from 'node:test'
import assert from 'node:assert/strict'
import { createState, applyAction, route, ring, retire, FINISH } from '../src/games/flight/engine.js'
import { pickMove } from '../src/games/flight/ai.js'

function play(s,action,d) {
  const r=applyAction(s,action,()=>d)
  assert.ok(r.ok,r.error)
  return r.state
}
const roll = (s,n) => play(s,{roll:true},n)
const move = (s,i=0) => play(s,{plane:i})
test('起飞、过轮、禁止重掷与伪造点数、三连六', () => {
  const s=createState()
  assert.ok(!applyAction(s,{roll:true,dice:6}).ok)
  assert.equal(roll(s,5).turn,2)
  const first=roll(s,6)
  assert.ok(!applyAction(first,{roll:true}).ok)
  assert.ok(!applyAction(first,{plane:4}).ok)
  const launched=move(first)
  assert.equal(launched.planes[0][0],0)
  assert.equal(launched.turn,1)
  assert.ok(!applyAction(roll(launched,2),{plane:1}).ok)
  const third=roll(move(roll(launched,6)),6)
  assert.equal(third.turn,2)
  assert.equal(third.planes[0][0],6)
  assert.equal(third.streak,0)
})
test('飞跳连锁、终点折返、专属跑道与精确到达', () => {
  assert.deepEqual(route(13,3),[16,20,32])
  assert.deepEqual(route(17,3),[20,32,36])
  assert.deepEqual(route(46,2),[48])
  assert.deepEqual(route(55,6),[51])
  assert.equal(ring(createState(),1,51),null)
  const s=createState()
  s.planes[0]=[56,56,56,54]
  const end=move(roll(s,2),3)
  assert.equal(end.winner,1)
  assert.ok(!applyAction(end,{roll:true}).ok)
  assert.ok(!retire(end,1).ok)
})
test('沿途三个落点撞回敌机，保留己方叠机与跑道飞机，原局面不可变', () => {
  const s=createState({count:4})
  s.planes=[[17,36,-1,-1],[7,7,19,23],[54,54,54,54],[-1,-1,-1,-1]]
  const a=move(roll(s,3))
  assert.equal(a.lastCaptures.length,4)
  assert.deepEqual(a.planes[0],[36,36,-1,-1])
  assert.deepEqual(a.planes[2],s.planes[2])
  assert.equal(s.planes[1][0],7)
  assert.equal(retire(a,2).state.turn,3)
})
test('遍历所有合法起点与骰点，落点不越界，四方旋转一致', () => {
  const s=createState({count:4})
  for(let i=0;i<FINISH;i++) for(let d=1;d<=6;d++) {
    for(const p of route(i,d)) assert.ok(p>=0 && p<=FINISH)
    if(i<=50) assert.equal(ring(s,4,i),(39+i)%52)
  }
})
test('90 局可复现模拟，覆盖三档 AI 和全部人数', () => {
  let seed=29
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const original=Math.random
  try {
    Math.random=random
    for(const level of ['easy','normal','hard']) for(const count of [2,3,4]) for(let i=0;i<10;i++){
      let s=createState({count})
      for(let n=0;n<5000&&!s.over;n++){
        s=play(s,pickMove(s,level),1+Math.floor(random()*6))
        assert.ok(s.turn>=1 && s.turn<=count)
      }
      assert.ok(s.over && s.planes[s.winner-1].every(p=>p===FINISH))
    }
  } finally { Math.random=original }
})
