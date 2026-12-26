import { ref } from 'vue'

const configured = import.meta.env.VITE_ROOM_URL?.trim()
export const roomEnabled = !!configured || import.meta.env.MODE !== 'toy'
export const wsStatus = ref('off')
let socket, timeout, retry
export function disconnect() {
  clearTimeout(retry)
  clearTimeout(timeout)
  const old = socket
  socket = null
  old?.close()
  wsStatus.value = 'off'
}

export function send(message) {
  if (socket?.readyState !== WebSocket.OPEN) return false
  socket.send(JSON.stringify(message))
  return true
}

// 除首次入座/恢复身份外不重发任何指令，避免断网后重放旧走法。
export function connect(request, receive, failed) {
  disconnect()
  if (!roomEnabled) return failed('当前版本仅支持同屏和 AI 对战')
  const endpoint = configured || (location.protocol === 'https:'?'wss:':'ws:')+'//'+location.host+'/ws'
  let attempts = 0
  function open() {
    wsStatus.value = 'connecting'
    let ws
    try { ws = socket = new WebSocket(endpoint) }
    catch { return failed('无法连接房间服务') }
    timeout = setTimeout(() => ws.close(), 7000)
    ws.onopen = () => { if (socket === ws) send(request) }
    ws.onmessage = e => {
      if (socket !== ws) return
      let m
      try { m = JSON.parse(e.data) } catch { return }
      if (m.type === 'init') {
        attempts = 0
        clearTimeout(timeout)
        wsStatus.value = 'on'
        request = {type:'join', code:m.code, seat:m.seat, secret:m.secret}
      } else if (m.type === 'error' && wsStatus.value !== 'on') return failed(m.message)
      receive(m)
    }
    ws.onclose = e => {
      if (socket !== ws) return
      clearTimeout(timeout)
      wsStatus.value = 'off'
      if (e.code === 4001) return failed('此座位已在另一页面恢复')
      if (!request.secret || ++attempts > 8) return failed('房间服务暂时不可用，请稍后再试', !!request.secret)
      retry = setTimeout(open, Math.min(5000, 700*attempts))
    }
  }
  open()
}
