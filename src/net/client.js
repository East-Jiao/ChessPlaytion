// WebSocket 客户端：自动重连 + 同源 /ws（开发经 Vite 代理，生产同服务器）
import { ref } from 'vue'

export const wsStatus = ref('off') // off | connecting | on
let ws = null
let closedByUs = false
let retryTimer = 0
const queue = []
const listeners = new Map() // type -> Set<fn>

export function on(type, fn) {
  if (!listeners.has(type)) listeners.set(type, new Set())
  listeners.get(type).add(fn)
}

function emit(msg) {
  listeners.get(msg.type)?.forEach(fn => fn(msg))
}

export function connect() {
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return
  closedByUs = false
  wsStatus.value = 'connecting'
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  ws = new WebSocket(`${proto}://${location.host}/ws`)
  ws.onopen = () => {
    wsStatus.value = 'on'
    while (queue.length) ws.send(JSON.stringify(queue.shift()))
    emit({ type: '_open' })
  }
  ws.onmessage = e => {
    try { emit(JSON.parse(e.data)) } catch { /* 忽略坏包 */ }
  }
  ws.onclose = () => {
    wsStatus.value = 'off'
    emit({ type: '_close' })
    if (!closedByUs) {
      clearTimeout(retryTimer)
      retryTimer = setTimeout(connect, 2000)
    }
  }
  ws.onerror = () => { /* onclose 会跟进 */ }
}

export function send(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj))
  else queue.push(obj)
}

export function closeForever() {
  closedByUs = true
  clearTimeout(retryTimer)
  ws?.close()
}
