// 棋阁联机服务器：静态托管 dist/ + WebSocket 房间（服务器权威，所有走法在服务端校验）
// 开发：npm run dev（Vite 5175，/ws 代理到本服务）  生产：npm run build && npm start
import express from 'express'
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { PORT, ROOM_TTL_MS } from './config.mjs'
import { GAMES } from '../src/games/registry.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')

const app = express()
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^\/(?!ws).*/, (_req, res) => res.sendFile(join(dist, 'index.html')))
} else {
  app.get('/', (_req, res) => res.send('棋阁服务器已运行。请先 npm run build 生成前端页面。'))
}

const httpServer = createServer(app)
const wss = new WebSocketServer({ server: httpServer, path: '/ws' })

// ── 房间 ──
const rooms = new Map() // code -> room
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const genCode = () => Array.from({ length: 4 }, () => CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0]).join('')
const genSecret = () => Math.random().toString(36).slice(2) + Date.now().toString(36)

function makeRoom(gameKey, options) {
  const game = GAMES[gameKey]
  const code = genCode()
  const room = {
    code, gameKey, game,
    options: options ?? {},
    state: game.engine.createState(options ?? {}),
    seats: { 1: null, 2: null }, // seat -> { ws, secret, alive }
    created: Date.now(),
  }
  rooms.set(code, room)
  return room
}

function send(ws, payload) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(payload))
}
function broadcast(room, payload) {
  for (const seat of [1, 2]) {
    const p = room.seats[seat]
    if (p?.alive) send(p.ws, payload)
  }
}
function roomView(room) {
  return {
    code: room.code,
    gameKey: room.gameKey,
    options: room.options,
    state: room.state,
    opponentOnline: !!room.seats[1]?.alive && !!room.seats[2]?.alive,
  }
}
function touch(room) { room.lastActive = Date.now() }

wss.on('connection', ws => {
  ws.isAlive = true
  ws.on('pong', () => { ws.isAlive = true })
  let bound = null // { room, seat }

  ws.on('message', raw => {
    let msg
    try { msg = JSON.parse(raw) } catch { return }
    try { handle(ws, msg) } catch (err) {
      send(ws, { type: 'error', message: '服务器内部错误：' + err.message })
    }
  })

  function handle(ws, msg) {
    switch (msg.type) {
      case 'ping': send(ws, { type: 'pong' }); return

      case 'create': {
        const game = GAMES[msg.game]
        if (!game) return send(ws, { type: 'error', message: '未知的棋种' })
        const room = makeRoom(msg.game, msg.options)
        const secret = genSecret()
        room.seats[1] = { ws, secret, alive: true }
        bound = { room, seat: 1 }
        touch(room)
        send(ws, { type: 'init', seat: 1, secret, ...roomView(room) })
        return
      }

      case 'join': {
        const room = rooms.get(String(msg.code || '').toUpperCase())
        if (!room) return send(ws, { type: 'error', message: '房间不存在或已过期' })
        if (msg.secret && room.seats[msg.seat]?.secret === msg.secret) {
          // 断线重连
          room.seats[msg.seat].ws = ws
          room.seats[msg.seat].alive = true
          bound = { room, seat: msg.seat }
          touch(room)
          send(ws, { type: 'init', seat: msg.seat, secret: msg.secret, resumed: true, ...roomView(room) })
          broadcast(room, { type: 'opponent-online', online: !!room.seats[1]?.alive && !!room.seats[2]?.alive })
          return
        }
        // 空位或已断线的座位都可以入座（页面未点离开就关闭的玩家不会永久占位）
        const emptySeat = !room.seats[1] ? 1 : !room.seats[2] ? 2 : null
        const deadSeat = !room.seats[1]?.alive ? 1 : !room.seats[2]?.alive ? 2 : null
        const freeSeat = emptySeat ?? deadSeat
        if (!freeSeat) return send(ws, { type: 'error', message: '房间已满（本房间支持两位玩家对弈）' })
        const secret = genSecret()
        room.seats[freeSeat] = { ws, secret, alive: true }
        bound = { room, seat: freeSeat }
        touch(room)
        send(ws, { type: 'init', seat: freeSeat, secret, ...roomView(room) })
        broadcast(room, { type: 'opponent-online', online: true })
        broadcast(room, { type: 'toast', text: `对手已加入，${room.game.players[freeSeat - 1]}就位` })
        return
      }

      case 'action': {
        if (!bound) return send(ws, { type: 'error', message: '尚未加入房间' })
        const { room, seat } = bound
        if (room.seats[seat]?.secret !== msg.secret) return send(ws, { type: 'error', message: '身份校验失败，请重进房间' })
        const st = room.state
        if (!msg.action) return
        if (msg.action.resign) {
          // 认输：认输方的对手获胜
          let newState
          if (st.turn === seat) {
            const r = room.game.engine.applyAction(st, { resign: true })
            if (!r.ok) return send(ws, { type: 'error', message: r.error })
            newState = r.state
          } else {
            newState = { ...st, over: true, winner: st.turn, resultText: `${room.game.players[seat - 1]}认输`, phase: st.phase === 'mark' ? 'done' : st.phase }
          }
          room.state = newState
          touch(room)
          broadcast(room, { type: 'state', ...roomView(room) })
          return
        }
        if (st.over && !msg.action.confirm) return send(ws, { type: 'error', message: '对局已结束' })
        if (!st.over && room.game.engine.serverTurn(st) !== seat) return send(ws, { type: 'error', message: '还没轮到你' })
        const r = room.game.engine.applyAction(st, msg.action)
        if (!r.ok) return send(ws, { type: 'error', message: r.error })
        room.state = r.state
        touch(room)
        broadcast(room, { type: 'state', ...roomView(room) })
        return
      }

      case 'rematch': {
        if (!bound) return
        const { room } = bound
        room.state = room.game.engine.createState(room.options)
        touch(room)
        broadcast(room, { type: 'rematch', ...roomView(room) })
        broadcast(room, { type: 'toast', text: '再来一局！新对局开始' })
        return
      }

      case 'leave': {
        cleanupBound()
        return
      }
    }
  }

  function cleanupBound() {
    if (!bound) return
    const { room, seat } = bound
    const p = room.seats[seat]
    if (p && p.ws === ws) p.alive = false
    broadcast(room, { type: 'opponent-online', online: !!room.seats[1]?.alive && !!room.seats[2]?.alive })
    bound = null
  }

  ws.on('close', () => {
    cleanupBound()
  })
})

// 心跳：清理死连接
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue }
    ws.isAlive = false
    ws.ping()
  }
}, 30000)

// 过期房间清理
setInterval(() => {
  const now = Date.now()
  for (const [code, room] of rooms) {
    const anyAlive = room.seats[1]?.alive || room.seats[2]?.alive
    const last = room.lastActive ?? room.created
    if (!anyAlive && now - last > ROOM_TTL_MS) rooms.delete(code)
  }
}, 60000)

httpServer.listen(PORT, () => {
  console.log(`棋阁服务器已启动：http://localhost:${PORT}  (WebSocket: ws://localhost:${PORT}/ws)`)
})
