import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({mode}) => {
  const toy = mode === 'toy'
  const url = loadEnv(mode, process.cwd()).VITE_ROOM_URL?.trim()
  if (toy && url) {
    const ws = new URL(url)
    if (ws.protocol !== 'wss:' || ws.username || ws.password || ws.hash || ws.search)
      throw Error('Toy 联机地址必须使用 wss:// 且不能包含凭据、参数或片段')
  }
  return {
    base:'./',
    plugins:[vue()],
    build:{outDir:toy?'dist-toy':'dist'},
    server:{
      port:5175,
      proxy:{'/ws':{target:'ws://127.0.0.1:3001',ws:true}},
    },
  }
})
