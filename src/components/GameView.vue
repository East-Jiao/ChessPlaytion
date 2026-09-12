<script setup>
// 对局页：顶部信息条 + 棋盘（含终局遮罩）+ 侧栏
import { computed, onMounted } from 'vue'
import { session, game, wsStatus, myPlayerLabel, isMyTurn, rematch, leaveToLobby, ui } from '../state/store.js'
import { LEVELS } from '../games/ai.js'
import BoardXiangqi from './BoardXiangqi.vue'
import BoardChess from './BoardChess.vue'
import BoardGo from './BoardGo.vue'
import BoardJungle from './BoardJungle.vue'
import BoardCheckers from './BoardCheckers.vue'
import SidePanel from './SidePanel.vue'

const boardComp = computed(() => {
  switch (session.gameKey) {
    case 'xiangqi': return BoardXiangqi
    case 'chess': return BoardChess
    case 'go':
    case 'gomoku': return BoardGo
    case 'jungle': return BoardJungle
    case 'checkers': return BoardCheckers
    default: return null
  }
})
const boardProps = computed(() =>
  session.gameKey === 'go' || session.gameKey === 'gomoku' ? { gameKey: session.gameKey } : {},
)

const modeLabel = computed(() => {
  if (session.mode === 'local') return '本地对战'
  if (session.mode === 'ai') {
    const lv = LEVELS.find(l => l.key === session.level)
    return `AI 对战 · ${lv?.name ?? session.level}`
  }
  return '联机房间'
})

const statusLine = computed(() => {
  const st = session.state
  if (!st) return ''
  if (st.over) return st.resultText
  if (ui.aiThinking) return 'AI 思考中…'
  if (st.statusText) return `${st.statusText}！`
  if (isMyTurn()) return `轮到${session.mode === 'local' || session.mode === 'ai' ? game().players[st.turn - 1] : '你'}行棋`
  return session.mode === 'online' ? '等待对手行棋…' : ''
})

const overTitle = computed(() => {
  const st = session.state
  if (!st?.over) return ''
  if (session.mode === 'ai') {
    if (st.winner === session.seat) return '🎉 你赢了'
    if (st.winner) return `AI（${game().players[st.winner - 1]}）获胜`
  }
  return st.resultText
})

onMounted(() => {
  document.title = `${game()?.name ?? '对弈'} · 棋阁`
})
</script>

<template>
  <div class="gameview">
    <header class="bar">
      <div class="left">
        <b class="gname">{{ game()?.name }}</b>
        <span class="mode-chip">{{ modeLabel }}</span>
        <span v-if="session.mode === 'online'" class="seat-chip">你是 {{ myPlayerLabel() }}</span>
        <span v-if="session.mode === 'online'" class="code-chip" title="房间码">房号 {{ session.code }}</span>
        <span class="ws" :class="wsStatus" :title="`连接状态：${wsStatus}`" />
      </div>
      <div class="status" :class="{ over: session.state?.over, think: ui.aiThinking }">{{ statusLine }}</div>
    </header>

    <div class="main">
      <div class="board-wrap">
        <component :is="boardComp" v-bind="boardProps" />
        <!-- 终局遮罩：明确告知结果，避免"悄悄结束" -->
        <Transition name="over">
          <div v-if="session.state?.over" class="over-mask">
            <div class="over-card">
              <div class="seal">{{ session.state.winner === 0 ? '和' : '胜' }}</div>
              <b class="over-title">{{ overTitle || session.state.resultText }}</b>
              <p v-if="overTitle && session.state.resultText !== overTitle" class="over-sub">{{ session.state.resultText }}</p>
              <div class="over-row">
                <button class="btn primary" @click="rematch">再来一局</button>
                <button class="btn" @click="leaveToLobby">返回大厅</button>
              </div>
            </div>
          </div>
        </Transition>
      </div>
      <SidePanel />
    </div>
  </div>
</template>

<style scoped>
.gameview {
  width: min(1200px, 96vw);
  margin: 0 auto;
  padding: 14px 0 44px;
  flex: 1;
}
.bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 4px 14px;
  flex-wrap: wrap;
}
.gname { font-size: 19px; letter-spacing: 0.2em; }
.mode-chip, .seat-chip, .code-chip {
  font-size: 12px;
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--line);
  color: var(--ink-dim);
  letter-spacing: 0.1em;
}
.code-chip { color: var(--accent); border-color: rgba(232, 176, 75, 0.4); }
.ws {
  width: 9px; height: 9px;
  border-radius: 50%;
  background: #666;
}
.ws.on { background: var(--ok); box-shadow: 0 0 6px rgba(127, 191, 127, 0.8); }
.ws.connecting { background: var(--accent); }
.status {
  margin-left: auto;
  font-size: 14px;
  letter-spacing: 0.08em;
  color: var(--ink);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0.03));
  border: 1px solid var(--line);
  padding: 7px 16px;
  border-radius: 999px;
}
.status.over { color: var(--accent); border-color: rgba(232, 176, 75, 0.55); font-weight: 700; }
.status.think { color: #9fc3ff; }

.main {
  display: flex;
  gap: 20px;
  align-items: flex-start;
  --board: min(64vh, 620px);
}
.board-wrap { position: relative; border-radius: 14px; }

/* 终局遮罩 */
.over-mask {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  background: rgba(14, 16, 20, 0.55);
  backdrop-filter: blur(3px);
  border-radius: 12px;
}
.over-enter-active, .over-leave-active { transition: opacity 0.3s ease; }
.over-enter-active .over-card { transition: transform 0.35s cubic-bezier(0.2, 1.4, 0.4, 1); }
.over-enter-from, .over-leave-to { opacity: 0; }
.over-enter-from .over-card { transform: scale(0.85); }

.over-card {
  background: linear-gradient(180deg, #2b303b, #232830);
  border: 1px solid rgba(232, 176, 75, 0.5);
  border-radius: 16px;
  padding: 26px 34px 24px;
  text-align: center;
  box-shadow: 0 30px 70px -20px rgba(0, 0, 0, 0.9);
  min-width: 240px;
}
.seal {
  width: 58px; height: 58px;
  margin: 0 auto 12px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  font-size: 26px;
  font-weight: 800;
  font-family: 'KaiTi', serif;
  color: #3c2f12;
  background: radial-gradient(circle at 33% 28%, #f4dd9a, #dfae4e 60%, #c98f2a);
  box-shadow: 0 8px 20px -6px rgba(220, 165, 40, 0.7);
}
.over-title { display: block; font-size: 20px; letter-spacing: 0.12em; }
.over-sub { margin-top: 6px; font-size: 12px; color: var(--ink-dim); letter-spacing: 0.08em; }
.over-row { margin-top: 18px; display: flex; gap: 10px; justify-content: center; }

@media (max-width: 980px) {
  .main { flex-direction: column; align-items: center; --board: min(94vw, 72vh); }
  .status { margin-left: 0; }
}
</style>
