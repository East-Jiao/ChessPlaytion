import { randomBytes, randomInt } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { GAMES, playersReady } from '../src/games/registry.js'
import { ROOM_TTL_MS } from './config.mjs'

const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const newCode = () => Array.from({length:4}, () => alphabet[randomInt(alphabet.length)]).join('')
const online = p => p?.ws?.readyState === WebSocket.OPEN
function send(ws, data) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data))
}

function optionsFor(key, options) {
  if (key === 'go') return { size: GAMES.go.sizes.includes(options?.size) ? options.size : 19 }
  if (key === 'flight') return { count: [2,3,4].includes(options?.count) ? options.count : 2 }
  return {}
}

function presence(room) {
  return { seats: room.seats.map(online), votes: [...room.votes] }
}
function view(room) {
  // 重复局面的历史仅供服务端校验，避免每次广播整份围棋历史。
  const { hashes, posCounts, ...state } = room.state
  return { ...presence(room), revision: room.revision, state }
}
function broadcast(room, payload) {
  for (const p of room.seats) send(p?.ws, payload)
}

export function attachRooms(server, {ttl = ROOM_TTL_MS, interval = 30000} = {}) {
  const wss = new WebSocketServer({server, path:'/ws', maxPayload:2048})
  const rooms = new Map()
  const allowed = process.env.ROOM_ORIGINS?.split(',').map(s=>s.trim()).filter(Boolean)
  wss.on('connection', (ws, req) => {
    if (allowed?.length && !allowed.includes(req.headers.origin)) return ws.close(1008, 'origin')
    ws.alive = true
    ws.on('pong', () => { ws.alive = true })
    ws.on('error', () => ws.terminate())
    let room, seat
    let limit = 0, start = Date.now()
    const fail = message => send(ws, { type:'error', message })
    function detach(leave) {
      if (!room) return
      const p = room.seats[seat - 1]
      if (p?.ws === ws) {
        if (leave) room.seats[seat - 1] = null
        else { p.ws = null; p.disconnected = Date.now() }
        room.votes.clear()
        if (!room.seats.some(Boolean)) rooms.delete(room.code)
        else broadcast(room, {type:'presence', ...presence(room)})
      }
      room = null
    }
    ws.on('close', () => detach(false))
    function enter(r, index, resumed = false) {
      room = r
      seat = index + 1
      const previous = r.seats[index]
      const secret = resumed ? previous.secret : randomBytes(24).toString('hex')
      r.seats[index] = { ws, secret }
      previous?.ws?.close(4001, 'rejoined')
      send(ws, {type:'init', code:r.code, gameKey:r.key, options:r.options,
        seat, secret, resumed, ...view(r)})
      broadcast(r, {type:'presence', ...presence(r)})
    }
    function handle(msg) {
      if (msg.type === 'leave') return detach(true)
      if (!room) {
        if (msg.type === 'create') {
          const key = msg.game
          if (typeof key !== 'string' || !Object.hasOwn(GAMES,key)) return fail('未知棋种')
          if (rooms.size >= 2000) return fail('房间已满，请稍后再试')
          const options = optionsFor(key,msg.options)
          let code
          do { code = newCode() } while (rooms.has(code))
          const engine = GAMES[key].engine
          const r = {code, key, engine, options, state:engine.createState(options), revision:0,
            seats:Array(options.count ?? 2).fill(null), votes:new Set()}
          rooms.set(code,r)
          return enter(r,0)
        }
        if (msg.type !== 'join') return fail('请先加入房间')
        const r = rooms.get(String(msg.code).toUpperCase())
        if (!r) return fail('房间不存在或已过期')
        if (msg.secret || msg.seat) {
          if (!Number.isInteger(msg.seat) || !msg.secret || r.seats[msg.seat-1]?.secret !== msg.secret)
            return fail('座位已失效，请重新加入')
          return enter(r,msg.seat-1,true)
        }
        const index = r.seats.findIndex((p,i) =>
          !p && (r.state.over || !r.state.retired?.includes(i+1)))
        if (index < 0) return fail('房间已满或正在等待断线玩家')
        return enter(r,index)
      }
      if (room.seats[seat-1]?.ws !== ws) return fail('座位已失效')
      if (!playersReady(room.seats.map(online), room.state)) return fail('等待所有玩家就位')
      if (msg.revision !== room.revision) return fail('棋局已更新，请重新操作')
      if (msg.type === 'rematch') {
        if (!room.seats.every(online)) return fail('重新开局需要所有座位就绪')
        room.votes.add(seat)
        if (room.votes.size !== room.seats.length)
          return broadcast(room,{type:'presence',...presence(room)})
        room.state = room.engine.createState(room.options)
      } else if (msg.type === 'action') {
        const s = room.state
        const a = msg.action
        if (s.over || !a || typeof a !== 'object' || Array.isArray(a)) return fail('当前不能操作')
        let result
        if (a.resign === true) {
          result = room.key === 'flight' ? room.engine.retire(s,seat)
            : room.engine.applyAction({...s,turn:seat}, {resign:true})
        } else {
          if (a.resign || s.turn !== seat) return fail('还没轮到你')
          result = room.key === 'flight' ? room.engine.applyAction(s,a,()=>randomInt(1,7))
            : room.engine.applyAction(s,a)
        }
        if (!result.ok) return fail(result.error)
        room.state = result.state
      } else return fail('无效操作')
      room.votes.clear()
      room.revision++
      broadcast(room,{type:'state', reset:msg.type==='rematch', ...view(room)})
    }
    ws.on('message', raw => {
      if (Date.now()-start >= 1000) { limit = 0; start = Date.now() }
      if (++limit > 30) return ws.close(1008,'rate')
      try { handle(JSON.parse(raw)) } catch { fail('消息格式有误') }
    })
  })
  const timer = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate()
      else { ws.alive = false; ws.ping() }
    }
    for (const [code, room] of rooms) {
      room.seats.forEach((p,i) => {
        if (p && !p.ws && Date.now()-p.disconnected >= ttl) room.seats[i]=null
      })
      if (!room.seats.some(Boolean)) rooms.delete(code)
    }
  }, interval)
  wss.on('close', () => clearInterval(timer))
  return wss
}
