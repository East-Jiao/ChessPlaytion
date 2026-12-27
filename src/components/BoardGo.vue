<script setup>
// 围棋 / 五子棋棋盘（路数自适应）：木纹底 + 星位 + 落子 + 数子标注
import { computed } from 'vue'
import { session, currentPuzzle, ui, isMyTurn, sendAction } from '../state/store.js'
import { GAMES } from '../games/registry.js'

const props = defineProps({ gameKey: { type: String, required: true } })
const engine = computed(() => GAMES[props.gameKey].engine)
const state = computed(() => session.state)
const size = computed(() => state.value.size ?? 15)
const isGo = computed(() => props.gameKey === 'go')

const canAct = computed(() => {
  if (!state.value || state.value.over) return false
  return isMyTurn()
})

const PADDING = 0.55
const span = computed(() => size.value - 1 + PADDING * 2)

function posStyle(i) {
  const x = i % size.value, y = (i / size.value) | 0
  return {
    left: `${((x + PADDING) / span.value) * 100}%`,
    top: `${((y + PADDING) / span.value) * 100}%`,
  }
}
function lineAttr(n) { return PADDING + n }

/** 星位 */
const stars = computed(() => {
  const s = size.value
  const edge = s >= 13 ? 3 : 2
  const c = (s - 1) / 2
  if (s !== 19) {
    const list = [edge, s - 1 - edge]
    if (s % 2 === 1) list.push(c)
    const out = []
    for (const x of list) for (const y of list) out.push({ x, y })
    return [...new Set(out.map(p => p.x + '-' + p.y))].map(k => { const [x, y] = k.split('-'); return { x: +x, y: +y } })
  }
  const e = 3, m = 9
  const out = []
  for (const x of [e, m, s - 1 - e]) for (const y of [e, m, s - 1 - e]) out.push({ x, y })
  return out
})

function click(i) {
  if (!canAct.value) return
  const st = state.value
  if (isGo.value && st.phase === 'mark') {
    if (st.board[i] !== 0) sendAction({ mark: i })
    return
  }
  if (st.board[i] !== 0) return
  sendAction({ at: i })
}

/** 数子阶段地盘图 */
const terrMap = computed(() => {
  if (!isGo.value || !state.value || state.value.phase === 'play') return null
  try { return engine.value.territoryMap(state.value) } catch { return null }
})

const deadSet = computed(() => new Set(state.value.dead ?? []))
const winSet = computed(() => new Set(state.value.winLine ?? []))
</script>

<template>
  <div v-if="state" class="board-frame goban" :class="{ small: size <= 9 }">
    <svg class="grid" :viewBox="`0 0 ${span} ${span}`" aria-hidden="true">
      <g stroke="rgba(60,42,20,0.85)" stroke-width="0.022">
        <line v-for="n in size" :key="'r' + n" :x1="lineAttr(n - 1)" :y1="lineAttr(0)" :x2="lineAttr(n - 1)" :y2="lineAttr(size - 1)" />
        <line v-for="n in size" :key="'c' + n" :x1="lineAttr(0)" :y1="lineAttr(n - 1)" :x2="lineAttr(size - 1)" :y2="lineAttr(n - 1)" />
        <line :x1="lineAttr(0)" :y1="lineAttr(0)" :x2="lineAttr(0)" :y2="lineAttr(size - 1)" stroke-width="0.05" />
        <line :x1="lineAttr(0)" :y1="lineAttr(size - 1)" :x2="lineAttr(size - 1)" :y2="lineAttr(size - 1)" stroke-width="0.05" />
        <line :x1="lineAttr(size - 1)" :y1="lineAttr(0)" :x2="lineAttr(size - 1)" :y2="lineAttr(size - 1)" stroke-width="0.05" />
        <line :x1="lineAttr(0)" :y1="lineAttr(0)" :x2="lineAttr(size - 1)" :y2="lineAttr(0)" stroke-width="0.05" />
      </g>
      <circle v-for="(s, k) in stars" :key="'s' + k" :cx="lineAttr(s.x)" :cy="lineAttr(s.y)" r="0.075" fill="rgba(60,42,20,0.9)" />
    </svg>

    <!-- 交叉点交互层 -->
    <button
      v-for="i in size * size" :key="'pt' + i"
      class="point" type="button" tabindex="-1"
      :style="posStyle(i - 1)"
      @click="click(i - 1)"
    />

    <!-- 地盘标注（数子阶段） -->
    <template v-if="terrMap">
      <span
        v-for="(owner, i) in terrMap" :key="'ter' + i"
        v-show="owner === 1 || owner === 2"
        class="terr" :class="owner === 1 ? 'b' : 'w'"
        :style="posStyle(i)"
      />
    </template>

    <!-- 棋子 -->
    <div
      v-for="i in size * size" :key="'st' + i"
      v-show="state.board[i - 1]"
      class="stone" :class="[state.board[i - 1] === 1 ? 'black' : 'white', {
        last: state.lastMove === i - 1,
        win: winSet.has(i - 1),
        dead: deadSet.has(i - 1),
      }]"
      :style="posStyle(i - 1)"
    />

    <span v-if="session.mode==='puzzle' && !state.over" class="marked" :style="posStyle(currentPuzzle().target)" />
    <span v-if="ui.hint" class="solve-hint" :style="posStyle(ui.hint.at)" />
    <!-- 提子标记 -->
    <span
      v-for="i in (state.lastCaptures || [])" :key="'cap' + i"
      class="captured-mark" :style="posStyle(i)"
    />
  </div>
</template>

<style scoped>
.goban {
  width: var(--board);
  aspect-ratio: 1;
  background:
    repeating-linear-gradient(93deg, rgba(120, 80, 30, 0.07) 0 2px, transparent 2px 7px, rgba(255, 235, 180, 0.05) 7px 9px, transparent 9px 16px),
    radial-gradient(130% 95% at 30% 16%, rgba(255, 238, 190, 0.4), transparent 58%),
    linear-gradient(150deg, #e6bc7d, #d5a25f 58%, #bd8946);
  border: 1px solid #54401f;
  border-radius: 10px;
  padding: 3px;
  box-shadow: 0 26px 60px -26px rgba(0, 0, 0, 0.85), inset 0 2px 0 rgba(255, 255, 255, 0.3);
}
.grid { position: absolute; inset: 0; width: 100%; height: 100%; }

.point {
  position: absolute;
  width: calc(96% / v-bind('size'));
  height: calc(96% / v-bind('size'));
  transform: translate(-50%, -50%);
  background: none;
  border: none;
  border-radius: 50%;
  padding: 0;
  cursor: pointer;
}

.stone {
  position: absolute;
  width: calc(96% / v-bind('size'));
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  pointer-events: none;
  transition: transform 0.12s ease;
}
.stone.black {
  background: radial-gradient(circle at 33% 28%, #6d6d6d, #2c2c2c 52%, #0a0a0a 92%);
  box-shadow: 0 3px 6px -1px rgba(20, 12, 0, 0.7), inset 0 -2px 4px rgba(0, 0, 0, 0.55), inset 0 2px 3px rgba(255, 255, 255, 0.28);
}
.stone.white {
  background: radial-gradient(circle at 33% 28%, #ffffff, #f0f0ec 55%, #c2c2bc 92%);
  box-shadow: 0 3px 6px -1px rgba(20, 12, 0, 0.6), inset 0 -2px 4px rgba(150, 150, 140, 0.5), inset 0 2px 3px rgba(255, 255, 255, 0.95);
}
.stone.last::after {
  content: "";
  position: absolute;
  inset: 38%;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 3px rgba(0, 0, 0, 0.4);
}
.stone.win {
  box-shadow: 0 0 0 2.5px var(--accent), 0 3px 6px -1px rgba(30, 20, 5, 0.6);
}
.stone.dead {
  opacity: 0.38;
}
.stone.dead::before {
  content: "✕";
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 60%;
  color: #c0392b;
  font-weight: 700;
}

.terr {
  position: absolute;
  width: calc(42% / v-bind('size'));
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 2px;
  pointer-events: none;
}
.terr.b { background: rgba(20, 20, 20, 0.75); }
.terr.w { background: rgba(255, 255, 255, 0.9); }

.captured-mark {
  position: absolute;
  width: calc(60% / v-bind('size'));
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  border: 2px solid rgba(224, 95, 78, 0.9);
  pointer-events: none;
}
.stone.last{animation:drop .27s ease-out}
@keyframes drop{from{opacity:.65;transform:translate(-50%,-78%) scale(1.24)}}
.marked,.solve-hint{position:absolute;transform:translate(-50%,-50%);aspect-ratio:1;border-radius:50%;pointer-events:none}
.marked{width:5.8%;border:3px solid #bf321f;box-shadow:0 0 0 1px #fff9}
.solve-hint{width:8%;background:#d7ffac9e;border:3px dashed #154f3e}
</style>
