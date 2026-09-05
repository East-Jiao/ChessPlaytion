import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

const app = createApp(App)
// 调试辅助：收集渲染错误（可通过 window.__errs 查看）
if (typeof window !== 'undefined') {
  window.__errs = []
  app.config.errorHandler = (err, _inst, info) => {
    window.__errs.push(String((err && err.stack) || err) + ` [${info}]`)
    console.error(err)
  }
}
app.mount('#app')
