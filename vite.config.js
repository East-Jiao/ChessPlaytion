import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5175,
    // 开发模式下把 /ws 代理到本地联机服务器（npm start）
    proxy: { '/ws': { target: 'ws://localhost:3001', ws: true } },
  },
})
