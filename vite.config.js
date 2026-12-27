import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({mode}) => ({
  base:'./',
  plugins:[vue()],
  build:{outDir:mode==='toy'?'dist-toy':'dist'},
  server:{port:5175},
}))
