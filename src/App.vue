<script setup>
import Levels from './components/Levels.vue'
import { app, session, ui } from './state/store.js'
import Lobby from './components/Lobby.vue'
import GameView from './components/GameView.vue'
</script>

<template>
  <Lobby v-if="app.view === 'lobby'" />
  <GameView v-else-if="app.view === 'game' && session.state" />
  <Levels v-else-if="app.view === 'levels'" />

  <div class="toasts">
    <TransitionGroup name="t">
      <div v-for="t in ui.toasts" :key="t.id" class="toast" :class="t.kind">{{ t.text }}</div>
    </TransitionGroup>
  </div>
</template>

<style>
.t-enter-active, .t-leave-active { transition: all 0.25s ease; }
.t-enter-from, .t-leave-to { opacity: 0; transform: translateY(-6px); }
</style>
