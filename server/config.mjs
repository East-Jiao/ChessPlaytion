// 服务器配置：部署时改这里（或用环境变量 PORT 覆盖）
export const PORT = Number(process.env.PORT || 3001)
export const ROOM_TTL_MS = 10 * 60 * 1000 // 房间无人连接后保留时长
