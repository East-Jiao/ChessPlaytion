<script setup>
// 对局侧栏：行棋方指示 / 状态 / 被吃子 / 记谱 / 操作按钮
import { computed, ref } from 'vue'
import { session, game, engine, isMyTurn, myPlayerLabel, undoLocal, sendAction, rematch, leaveToLobby, ui, toast } from '../state/store.js'
import { isMuted, toggleMute } from '../sound.js'
import { RANK_NAME as JUNGLE_NAME } from '../games/jungle/engine.js'

const state = computed(() => session.state)
const isGo = computed(() => session.gameKey === 'go')
const isGomoku = computed(() => session.gameKey === 'gomoku')
const pairedNotation = computed(() => ['chess', 'xiangqi'].includes(session.gameKey))
const hasCaptures = computed(() => ['chess', 'xiangqi', 'jungle'].includes(session.gameKey))
const canUndo = computed(() => (session.mode === 'local' || session.mode === 'ai') && !state.value?.over && ui.lastLocalStates.length)

const turnLabel = computed(() => {
  if (!state.value) return ''
  const t = state.value.turn
  if (session.mode === 'ai') {
    if (state.value.over) return ''
    return t === session.seat ? `你（${game().players[t - 1]}）` : `AI（${game().players[t - 1]}）`
  }
  if (session.mode === 'local') return game().players[t - 1]
  return t === session.seat ? `你（${game().players[t - 1]}）` : `对手（${game().players[t - 1]}）`
})
const active = computed(() => {
  if (!state.value || state.value.over) return 0
  return state.value.turn
})

const PIECE_CHAR = {
  xiangqi: { rK: '帥', rA: '仕', rB: '相', rN: '馬', rR: '車', rC: '炮', rP: '兵', bK: '將', bA: '士', bB: '象', bN: '馬', bR: '車', bC: '砲', bP: '卒' },
  chess: { wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙', bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟' },
  jungle: Object.fromEntries(Object.entries(JUNGLE_NAME).flatMap(([n, c]) => [['b' + n, c], ['r' + n, c]])),
}
function capText(p) { return PIECE_CHAR[session.gameKey]?.[p] ?? p }

const liveText = computed(() => {
  if (!isGo.value || !state.value || state.value.phase === 'play') return ''
  try { return engine().liveScore(state.value).text } catch { return '' }
})

const muted = ref(isMuted())

/** 记谱行：象棋/国象两手合一行；其余棋种单手一行 */
const moveRows = computed(() => {
  const list = state.value?.moves ?? []
  if (!pairedNotation.value) {
    return list.map((m, k) => ({ no: k + 1, cells: [m] }))
  }
  const rows = []
  for (let k = 0; k < list.length; k += 2) rows.push({ no: k / 2 + 1, cells: list.slice(k, k + 2) })
  return rows
})

function copyLink() {
  const url = `${location.origin}/?room=${session.code}`
  navigator.clipboard?.writeText(url).then(
    () => toast('邀请链接已复制'),
    () => toast(`房间码：${session.code}`),
  )
}
</script>

<template>
  <aside v-if="state" class="side">
    <!-- 行棋方 -->
    <div class="turn-box">
      <div class="turn-dot" :class="[`side-${session.gameKey}`, active === 1 ? 'p1' : 'p2']" />
      <div class="turn-info">
        <b v-if="!state.over">{{ turnLabel }}行棋</b>
        <b v-else :class="{ win: state.winner }">{{ state.resultText }}</b>
        <span v-if="!state.over && ui.aiThinking" class="think">AI 思考中…</span>
        <span v-else-if="!state.over && state.statusText" class="status">{{ state.statusText }}！</span>
        <span v-else-if="!state.over" class="dim">
          {{ session.mode === 'local' ? '本地 · 同屏轮流' : isMyTurn() ? '轮到你走' : '等待对手…' }}
        </span>
      </div>
    </div>

    <!-- 围棋信息 -->
    <div v-if="isGo" class="sec">
      <div class="kv"><span>提子 黑 / 白</span><b>{{ state.captures[1] }} / {{ state.captures[2] }}</b></div>
      <div class="kv"><span>贴目</span><b>{{ state.komi }}</b></div>
      <div v-if="state.phase === 'mark'" class="kv"><span>实时形势</span><b>{{ liveText }}</b></div>
      <div v-if="state.phase === 'mark'" class="hint">点击棋子标记死棋，双方确认无误后点「确认数子」</div>
    </div>

    <!-- 被吃子 -->
    <div v-if="hasCaptures && (state.captured[1].length || state.captured[2].length)" class="sec">
      <h3>被吃棋子</h3>
      <div class="caps" v-if="state.captured[2].length">
        <span class="who">{{ game().players[0] }}吃</span>
        <span v-for="(p, k) in state.captured[2]" :key="'a' + k" class="cap-chip">{{ capText(p) }}</span>
      </div>
      <div class="caps" v-if="state.captured[1].length">
        <span class="who">{{ game().players[1] }}吃</span>
        <span v-for="(p, k) in state.captured[1]" :key="'b' + k" class="cap-chip">{{ capText(p) }}</span>
      </div>
    </div>

    <!-- 记谱 -->
    <div class="sec grow">
      <h3>对局记录</h3>
      <div class="moves">
        <div v-if="!moveRows.length" class="dim empty">尚未行棋</div>
        <div v-for="(row, k) in moveRows" :key="k" class="move-row">
          <i>{{ row.no }}.</i>
          <span v-for="(c, j) in row.cells" :key="j">{{ c }}</span>
        </div>
      </div>
    </div>

    <!-- 操作 -->
    <div class="ops">
      <button v-if="session.mode === 'local' || session.mode === 'ai'" class="btn" :disabled="!canUndo" @click="undoLocal">悔棋</button>
      <button v-if="isGo && state.phase === 'play' && !state.over" class="btn" :disabled="session.mode === 'online' && !isMyTurn()" @click="sendAction({ pass: true })">停着</button>
      <button v-if="isGo && state.phase === 'mark'" class="btn primary" @click="sendAction({ confirm: true })">确认数子</button>
      <button v-if="!state.over" class="btn danger" @click="sendAction({ resign: true })">认输</button>
      <button class="btn" @click="rematch">{{ state.over ? '再来一局' : '重开' }}</button>
      <button class="btn" @click="leaveToLobby">返回大厅</button>
      <button class="btn icon" :title="muted ? '开启音效' : '关闭音效'" @click="muted = toggleMute()">{{ muted ? '🔇' : '🔊' }}</button>
    </div>

    <div v-if="session.mode === 'online'" class="room-line">
      <span>房间 <b>{{ session.code }}</b></span>
      <span class="dot" :class="{ on: session.opponentOnline }" />
      <button class="link" @click="copyLink">复制邀请链接</button>
    </div>
  </aside>
</template>

<style scoped>
.side {
  width: 270px;
  flex: 0 0 270px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 16px;
  height: fit-content;
  max-height: calc(100dvh - 130px);
  min-height: 420px;
}
.turn-box {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 10px;
  background: var(--panel-strong);
}
.turn-dot {
  width: 30px; height: 30px;
  border-radius: 50%;
  flex: 0 0 auto;
}
/* 各棋种先后手配色：象棋 红黑；国象/围棋/五子棋 白黑；斗兽棋 p1 蓝 p2 红；跳棋 p1 红 p2-6 依次蓝绿黄紫橙 */
.turn-dot.side-xiangqi.p1 { background: radial-gradient(circle at 33% 30%, #fbe9c8, #e8c188 60%, #cfa060); border: 2px solid #b8342a; }
.turn-dot.side-xiangqi.p2 { background: radial-gradient(circle at 33% 30%, #efdfc2, #d9bd8d 60%, #bf9c63); border: 2px solid #33302a; }
.turn-dot.side-chess.p1, .turn-dot.side-go.p1, .turn-dot.side-gomoku.p1 { background: radial-gradient(circle at 33% 30%, #6a6a6a, #101010); border: 2px solid #555; }
.turn-dot.side-chess.p2, .turn-dot.side-go.p2, .turn-dot.side-gomoku.p2 { background: radial-gradient(circle at 33% 30%, #ffffff, #c9c9c9); border: 2px solid #999; }
.turn-dot.side-jungle.p1 { background: radial-gradient(circle at 33% 30%, #7db4e8, #35659e 60%, #27496f); border: 2px solid #27496f; }
.turn-dot.side-jungle.p2 { background: radial-gradient(circle at 33% 30%, #f0a08e, #c4543f 60%, #943527); border: 2px solid #943527; }
.turn-dot.side-checkers.p1 { background: radial-gradient(circle at 33% 30%, #f0a08e, #c4543f 60%, #943527); border: 2px solid #943527; }
.turn-dot.side-checkers.p2 { background: radial-gradient(circle at 33% 30%, #7db4e8, #35659e 60%, #27496f); border: 2px solid #27496f; }
.turn-dot.side-checkers.p3 { background: radial-gradient(circle at 33% 30%, #9ccf97, #5ba25a 60%, #35683a); border: 2px solid #35683a; }
.turn-dot.side-checkers.p4 { background: radial-gradient(circle at 33% 30%, #f2d98a, #d9ad45 60%, #9a7420); border: 2px solid #9a7420; }
.turn-dot.side-checkers.p5 { background: radial-gradient(circle at 33% 30%, #c1a2dd, #8a63b8 60%, #573a7c); border: 2px solid #573a7c; }
.turn-dot.side-checkers.p6 { background: radial-gradient(circle at 33% 30%, #f2c08c, #df8f45 60%, #a05a20); border: 2px solid #a05a20; }
.turn-info b { font-size: 15px; letter-spacing: 0.06em; display: block; }
.turn-info .win { color: var(--accent); }
.turn-info .status { color: var(--danger); font-weight: 700; font-size: 13px; }
.turn-info .dim { font-size: 12px; color: var(--ink-dim); }
.turn-info .think { color: #9fc3ff; font-size: 13px; font-weight: 700; }

.sec h3 {
  font-size: 12px;
  color: var(--ink-dim);
  letter-spacing: 0.2em;
  margin-bottom: 8px;
}
.sec.grow { flex: 1; display: flex; flex-direction: column; min-height: 120px; }
.kv { display: flex; justify-content: space-between; font-size: 13px; padding: 3px 0; color: var(--ink-dim); }
.kv b { color: var(--ink); }
.hint { margin-top: 8px; font-size: 12px; color: var(--accent); line-height: 1.6; }

.caps { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; margin-bottom: 6px; }
.caps .who { font-size: 11px; color: var(--ink-dim); margin-right: 2px; }
.cap-chip {
  min-width: 22px; height: 22px;
  padding: 0 4px;
  display: inline-grid;
  place-items: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid var(--line);
  font-size: 13px;
  font-family: 'KaiTi', serif;
}

.moves {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.move-row { display: flex; gap: 8px; padding: 3px 6px; border-radius: 6px; }
.move-row:nth-child(odd) { background: rgba(255, 255, 255, 0.04); }
.move-row i { color: var(--ink-dim); font-style: normal; min-width: 26px; text-align: right; }
.empty { padding: 8px 4px; }

.ops { display: flex; flex-wrap: wrap; gap: 8px; }
.ops .btn { padding: 8px 12px; font-size: 13px; flex: 1 1 auto; }
.ops .btn.icon { flex: 0 0 auto; }

.room-line {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-dim);
}
.room-line b { color: var(--accent); letter-spacing: 0.2em; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #666; }
.dot.on { background: var(--ok); }
.link {
  margin-left: auto;
  background: none;
  border: none;
  color: var(--accent);
  font-size: 12px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (max-width: 980px) {
  .side { width: 100%; flex: 1 1 auto; max-height: none; min-height: 0; }
  .moves { max-height: 200px; }
}
</style>
