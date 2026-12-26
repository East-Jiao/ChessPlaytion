import test from 'node:test'
import assert from 'node:assert/strict'
import { GAMES } from '../src/games/registry.js'
import { packs, initial, step, suggestion } from '../src/puzzles/index.js'
import { unpack, solved } from '../src/puzzles/position.js'
import { solve } from './solve-puzzles.mjs'

for (const [key,levels] of Object.entries(packs)) {
  const engine=GAMES[key].engine
  test(key+' 的 50 个局面互异，逐关核对最短强制解与全部防守',()=>{
    assert.equal(levels.length,50)
    const seen=new Set()
    for (const [index,p] of levels.entries()) {
      const start=initial(key,index)
      const label=key+' #'+(index+1)
      const id=JSON.stringify(start.board)
      assert.ok(!seen.has(id),label)
      seen.add(id)
      if (key==='go') {
        assert.equal(start.board[p.target],2)
        assert.deepEqual(start.hashes,[start.board.join('')])
        start.board.forEach((v,i)=>{
          if(v) assert.ok(engine.chainOf(start.board,9,i).libs>0,label)
        })
      } else {
        for (const piece of ['bK',key==='chess'?'wK':'rK'])
          assert.equal(start.board.filter(v=>v===piece).length,1,label)
        assert.ok(!engine.checked(start,1) && !engine.checked(start,2),label)
      }
      if(index) assert.ok(p.limit>=levels[index-1].limit,label)
      assert.deepEqual(solve(key,p,start,p.limit),p.lines,label)
      assert.ok(p.lines.length,label)
      for(const path of p.lines){
        assert.equal(path.length,p.limit*2-1,label)
        let state=start
        for(const [i,move] of path.entries()){
          assert.equal(state.turn,1+i%2,label)
          if(i%2===0) assert.ok(suggestion(key,state).label,label)
          const r=step(key,index,state,unpack(move))
          assert.ok(r.ok,label)
          state=r.state
          const end=i===path.length-1
          assert.equal(state.over,end,label)
          if (!end && i%2===0) {
            if (key==='go') assert.equal(engine.chainOf(state.board,9,p.target).libs,1,label)
            else assert.equal(state.statusText,'将军',label)
          }
        }
        assert.ok(solved(key,p,state),label)
        assert.equal(state.winner,1,label)
      }
      const options=key==='go'?start.board.map((_,at)=>({at})):engine.allLegalMoves(start)
      const wrong=options.find(m=>engine.applyAction(start,m).ok && !step(key,index,start,m).ok)
      assert.ok(wrong,label)
      assert.deepEqual(start,initial(key,index),label)
    }
  })
}
