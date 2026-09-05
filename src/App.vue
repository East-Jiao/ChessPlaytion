<script setup>
import { onMounted } from 'vue'
import { app, session, joinRoom, toast, ui, connect } from './state/store.js'
import Lobby from './components/Lobby.vue'
import GameView from './components/GameView.vue'

onMounted(() => {
  // 带 ?room=CODE 的链接直接加入房间
  const m = location.search.match(/[?&]room=([A-Za-z0-9]{4})/)
  if (m) {
    joinRoom(m[1].toUpperCase())
    history.replaceState(null, '', location.pathname)
  } else {
    connect() // 页面加载即连 WS：支持刷新后自动恢复对局
  }
  void toast
  void session
})
</script>

<template>
  <Lobby v-if="app.view === 'lobby'" />
  <GameView v-else-if="app.view === 'game' && session.state" />
  <div v-else class="loading">连接服务器中…</div>

  <div class="toasts">
    <TransitionGroup name="t">
      <div v-for="t in ui.toasts" :key="t.id" class="toast" :class="t.kind">{{ t.text }}</div>
    </TransitionGroup>
  </div>
</template>

<style>
.loading {
  flex: 1;
  display: grid;
  place-items: center;
  color: var(--ink-dim);
  letter-spacing: 0.3em;
}
.t-enter-active, .t-leave-active { transition: all 0.25s ease; }
.t-enter-from, .t-leave-to { opacity: 0; transform: translateY(-6px); }
</style>
