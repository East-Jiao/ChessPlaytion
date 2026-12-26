// 棋阁联机服务器：静态托管 dist/ + WebSocket 房间（服务器权威，所有走法在服务端校验）
// 开发：npm run dev（Vite 5175，/ws 代理到本服务）  生产：npm run build && npm start
import express from 'express'
import { createServer } from 'node:http'
import { attachRooms } from './rooms.mjs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { PORT } from './config.mjs'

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
attachRooms(httpServer)

httpServer.listen(PORT, () => {
  console.log(`棋阁服务器已启动：http://localhost:${PORT}  (WebSocket: ws://localhost:${PORT}/ws)`)
})
