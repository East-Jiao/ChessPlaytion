import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms.mjs'

async function setup(t, opts) {
  const server=createServer()
  const wss=attachRooms(server,opts)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{
    wss.clients.forEach(ws=>ws.terminate())
    wss.close()
    server.close()
  })
  return async () => {
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/ws')
    await once(ws,'open')
    const read=(type,check=()=>true)=>new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('等待超时 '+type)),3000)
      function handler(raw) {
        const m=JSON.parse(raw)
        if(m.type!==type || !check(m)) return
        clearTimeout(timeout)
        ws.off('message',handler)
        resolve(m)
      }
      ws.on('message',handler)
    })
    const send=(payload,type='init')=>{
      const result=read(type)
      ws.send(JSON.stringify(payload))
      return result
    }
    return {send,read,ws}
  }
}
test('四人房满员开局、座位保护、重连、点数校验及同步',async t=>{
  const open=await setup(t)
  const [a,b,c,d,e]=await Promise.all(Array.from({length:5},open))
  const {code,secret}=await a.send({type:'create',game:'flight',options:{count:4}})
  const action={type:'action',revision:0,action:{roll:true}}
  await a.send(action,'error')
  const join={type:'join',code}
  for(const p of [b,c,d]) await p.send(join)
  await b.send(action,'error')
  await a.send({...action,action:{roll:true,dice:6}},'error')
  const sync=d.read('state')
  const after=await a.send(action,'state')
  assert.deepEqual(after.state,(await sync).state)
  assert.ok(after.state.lastRoll>=1 && after.state.lastRoll<=6)
  await a.send(action,'error')
  const gone=d.read('presence',m=>!m.seats[0])
  a.ws.close()
  await gone
  await e.send(join,'error')
  await e.send({...join,seat:1,secret:'wrong'},'error')
  const restored=await e.send({...join,seat:1,secret})
  assert.ok(restored.resumed)
  assert.deepEqual(restored.state,after.state)
})
test('双人房越权拒绝、投票重开、认输、离开与补位',async t=>{
  const open=await setup(t)
  const [a,b,c]=await Promise.all([open(),open(),open()])
  await a.send({type:'create',game:'constructor'},'error')
  const {code}=await a.send({type:'create',game:'gomoku'})
  await b.send({type:'join',code})
  const action={type:'action',action:{at:15},revision:0}
  await b.send(action,'error')
  const result=await a.send(action,'state')
  assert.equal(result.state.board[15],1)
  const resign={...action,action:{resign:true},revision:1}
  assert.equal((await a.send(resign,'state')).state.winner,2)
  await b.send({...resign,revision:2},'error')
  const again={type:'rematch',revision:2}
  assert.deepEqual((await a.send(again,'presence')).votes,[1])
  const reset=await b.send(again,'state')
  assert.ok(reset.reset && !reset.state.moves.length)
  const left=b.read('presence',m=>!m.seats[0])
  a.ws.send(JSON.stringify({type:'leave'}))
  await left
  assert.equal((await c.send({type:'join',code})).seat,1)
})
test('飞行棋认输玩家离开后其余队可继续，结束后新玩家方能补位重开',async t=>{
  const open=await setup(t)
  const [a,b,c,d]=await Promise.all(Array.from({length:4},open))
  const {code}=await a.send({type:'create',game:'flight',options:{count:3}})
  const join={type:'join',code}
  await b.send(join)
  await c.send(join)
  const resign={type:'action',action:{resign:true},revision:0}
  const first=await a.send(resign,'state')
  assert.equal(first.state.turn,2)
  const left=b.read('presence',m=>!m.seats[0])
  a.ws.send(JSON.stringify({type:'leave'}))
  await left
  await d.send(join,'error')
  await b.send({type:'rematch',revision:1},'error')
  const moved=await b.send({type:'action',action:{roll:true},revision:1},'state')
  assert.equal(moved.revision,2)
  const end=await b.send({...resign,revision:2},'state')
  assert.equal(end.state.winner,3)
  assert.equal((await d.send(join)).seat,1)
  const again={type:'rematch',revision:3}
  await b.send(again,'presence')
  await c.send(again,'presence')
  const fresh=await d.send(again,'state')
  assert.deepEqual(fresh.state.retired,[])
  assert.equal(fresh.state.turn,1)
})
test('无人临时房自动过期',async t=>{
  const open=await setup(t,{ttl:40,interval:25})
  const a=await open()
  const {code}=await a.send({type:'create',game:'go'})
  a.ws.close()
  await once(a.ws,'close')
  await new Promise(resolve=>setTimeout(resolve,130))
  const b=await open()
  assert.match((await b.send({type:'join',code},'error')).message,/过期/)
})
