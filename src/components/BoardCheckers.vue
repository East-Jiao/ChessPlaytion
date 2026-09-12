<script setup>
// 跳棋棋盘：六角星 121 孔（SVG 连线 + 圆孔 + 圆片棋子）
import { computed } from 'vue'
import { session, ui, isMyTurn, sendAction } from '../state/store.js'
import { GAMES } from '../games/registry.js'
import { CELLS, DIRS, cellXY } from '../games/checkers/engine.js'

const state = computed(() => session.state)
const canAct = computed(() => !state.value.over && (session.mode === 'local' || isMyTurn()))

/** 营 → 拥有它的玩家色（出发营着玩家色淡底；未启用的营不着色） */
const CAMP_TINT_CLASS = ['tint-p1', 'tint-p2', 'tint-p3', 'tint-p4', 'tint-p5', 'tint-p6']
const PIECE_CLASS = { 1: 'red', 2: 'blue', 3: 'green', 4: 'yellow', 5: 'purple', 6: 'orange' }
function campClass(idx) {
  const camp = CELLS[idx].camp
  if (camp < 0 || !state.value) return ''
  const owner = state.value.camps.indexOf(camp) // 玩家编号 = 下标 + 1
  return owner >= 0 ? CAMP_TINT_CLASS[owner] : ''
}

// 归一化坐标（含边距）
const IDX = new Map(CELLS.map((c, i) => [i, c]))
const NB = CELLS.map((_, i) => {
  const { q, r } = CELLS[i]
  const out = []
  for (const [dq, dr] of DIRS) {
    const j = CELLS.findIndex(c => c.q === q + dq && c.r === r + dr)
    if (j >= 0) out.push(j)
  }
  return out
})
const positions = (() => {
  const raw = CELLS.map((_, i) => cellXY(i))
  const xs = raw.map(p => p[0]), ys = raw.map(p => p[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  const minY = Math.min(...ys), maxY = Math.max(...ys)
  const span = Math.max(maxX - minX, maxY - minY)
  return raw.map(([x, y]) => ({
    left: `${((x - minX) / span) * 92 + 4}%`,
    top: `${((y - minY) / span) * 92 + 4}%`,
  }))
})()

const links = (() => {
  const out = []
  const seen = new Set()
  const raw = CELLS.map((_, i) => cellXY(i))
  const xs = raw.map(p => p[0]), ys = raw.map(p => p[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  const minY = Math.min(...ys), maxY = Math.max(...ys)
  const span = Math.max(maxX - minX, maxY - minY)
  const norm = ([x, y]) => [((x - minX) / span) * 92 + 4, ((y - minY) / span) * 92 + 4]
  for (let i = 0; i < CELLS.length; i++) {
    for (const j of NB[i]) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`
      if (seen.has(key)) continue
      seen.add(key)
      const [x1, y1] = norm(raw[i])
      const [x2, y2] = norm(raw[j])
      out.push({ x1, y1, x2, y2 })
    }
  }
  return out
})()

function select(idx) {
  if (!canAct.value) return
  const st = state.value
  const p = st.board[idx]
  const owned = p && (session.mode === 'local' ? p === st.turn : p === session.seat)
  if (owned) {
    if (ui.selected === idx) { ui.selected = -1; ui.targets = []; return }
    ui.targets = GAMES.checkers.engine.legalMovesFrom(st, idx)
    ui.selected = ui.targets.length ? idx : -1
    return
  }
  if (ui.selected >= 0 && ui.targets.some(t => t.to === idx)) {
    sendAction({ from: ui.selected, to: idx })
  }
  ui.selected = -1
  ui.targets = []
}
</script>

<template>
  <div v-if="state" class="board-frame hopboard">
    <svg class="links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <line v-for="(l, k) in links" :key="'l' + k"
        :x1="l.x1" :y1="l.y1" :x2="l.x2" :y2="l.y2"
        stroke="rgba(74, 60, 34, 0.4)" stroke-width="0.25" />
    </svg>

    <!-- 孔位 + 点击层 -->
    <button
      v-for="i in CELLS.length" :key="'pt' + i"
      class="hole" type="button" tabindex="-1"
      :class="campClass(i - 1)"
      :style="positions[i - 1]"
      @click="select(i - 1)"
    />

    <!-- 最后一手标记 -->
    <template v-if="state.lastMove">
      <div class="ring from" :style="positions[state.lastMove.from]" />
      <div class="ring to" :style="positions[state.lastMove.to]" />
    </template>

    <!-- 棋子 -->
    <div
      v-for="i in CELLS.length" :key="'pc' + i"
      v-show="state.board[i - 1]"
      class="piece" :class="[PIECE_CLASS[state.board[i - 1]], { sel: ui.selected === i - 1 }]"
      :style="positions[i - 1]"
    />

    <!-- 合法落点 -->
    <div
      v-for="t in ui.targets" :key="'t' + t.to"
      class="target" :class="{ jump: t.jump }"
      :style="positions[t.to]"
      @click="select(t.to)"
    />
  </div>
</template>

<style scoped>
.hopboard {
  width: var(--board);
  aspect-ratio: 1;
  background:
    radial-gradient(130% 95% at 30% 16%, rgba(255, 240, 200, 0.45), transparent 55%),
    linear-gradient(158deg, #e0c795, #c8a86c 55%, #ab8a51);
  border: 1px solid #54401f;
  border-radius: 12px;
  padding: 6px;
  box-shadow: 0 26px 60px -26px rgba(0, 0, 0, 0.85), inset 0 2px 0 rgba(255, 255, 255, 0.3);
  position: relative;
}
.links { position: absolute; inset: 6px; width: calc(100% - 12px); height: calc(100% - 12px); }

.hole {
  position: absolute;
  width: 3.6%; height: 3.6%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(circle at 40% 32%, #6b5335, #40301a 75%);
  border: none;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.65);
  padding: 0;
  cursor: pointer;
  z-index: 2;
}
.hole.tint-p1 { box-shadow: 0 0 0 2.5px rgba(216, 116, 96, 0.75), inset 0 2px 4px rgba(0, 0, 0, 0.5); background: radial-gradient(circle at 40% 32%, #cf9280, #8e5138 78%); }
.hole.tint-p2 { box-shadow: 0 0 0 2.5px rgba(90, 149, 207, 0.75), inset 0 2px 4px rgba(0, 0, 0, 0.5); background: radial-gradient(circle at 40% 32%, #7ba2c9, #3c6288 78%); }
.hole.tint-p3 { box-shadow: 0 0 0 2.5px rgba(110, 180, 120, 0.7), inset 0 2px 4px rgba(0, 0, 0, 0.5); background: radial-gradient(circle at 40% 32%, #86ab83, #46653f 78%); }
.hole.tint-p4 { box-shadow: 0 0 0 2.5px rgba(224, 190, 90, 0.7), inset 0 2px 4px rgba(0, 0, 0, 0.5); background: radial-gradient(circle at 40% 32%, #cfb276, #8a6f34 78%); }
.hole.tint-p5 { box-shadow: 0 0 0 2.5px rgba(160, 120, 200, 0.7), inset 0 2px 4px rgba(0, 0, 0, 0.5); background: radial-gradient(circle at 40% 32%, #a68cc0, #5c4478 78%); }
.hole.tint-p6 { box-shadow: 0 0 0 2.5px rgba(224, 150, 90, 0.7), inset 0 2px 4px rgba(0, 0, 0, 0.5); background: radial-gradient(circle at 40% 32%, #cf9f76, #8a5c34 78%); }

.ring {
  position: absolute;
  width: 4.2%; aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  pointer-events: none;
  z-index: 3;
}
.ring.from { border: 2px solid rgba(90, 60, 20, 0.55); }
.ring.to { border: 2.5px solid rgba(200, 120, 30, 0.9); }

.piece {
  position: absolute;
  width: 4%; aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  pointer-events: none;
  z-index: 4;
  transition: box-shadow 0.15s ease;
}
.piece.red {
  background: radial-gradient(circle at 33% 28%, #f4a08c, #c25238 58%, #8e3320 92%);
  box-shadow: 0 3px 6px -1px rgba(60, 15, 5, 0.65), inset 0 2px 3px rgba(255, 255, 255, 0.5);
}
.piece.blue {
  background: radial-gradient(circle at 33% 28%, #92bfe8, #4f86bc 58%, #2c5079 92%);
  box-shadow: 0 3px 6px -1px rgba(15, 30, 55, 0.65), inset 0 2px 3px rgba(255, 255, 255, 0.5);
}
.piece.green {
  background: radial-gradient(circle at 33% 28%, #9ccf97, #5ba25a 58%, #35683a 92%);
  box-shadow: 0 3px 6px -1px rgba(20, 55, 25, 0.65), inset 0 2px 3px rgba(255, 255, 255, 0.5);
}
.piece.yellow {
  background: radial-gradient(circle at 33% 28%, #f2d98a, #d9ad45 58%, #9a7420 92%);
  box-shadow: 0 3px 6px -1px rgba(70, 50, 5, 0.65), inset 0 2px 3px rgba(255, 255, 255, 0.55);
}
.piece.purple {
  background: radial-gradient(circle at 33% 28%, #c1a2dd, #8a63b8 58%, #573a7c 92%);
  box-shadow: 0 3px 6px -1px rgba(45, 25, 70, 0.65), inset 0 2px 3px rgba(255, 255, 255, 0.5);
}
.piece.orange {
  background: radial-gradient(circle at 33% 28%, #f2c08c, #df8f45 58%, #a05a20 92%);
  box-shadow: 0 3px 6px -1px rgba(70, 35, 5, 0.65), inset 0 2px 3px rgba(255, 255, 255, 0.55);
}
.piece.sel {
  box-shadow: 0 0 0 2.5px var(--accent), 0 8px 16px -4px rgba(40, 25, 5, 0.75);
}

.target {
  position: absolute;
  width: 1.8%; aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: rgba(46, 125, 50, 0.92);
  box-shadow: 0 0 6px rgba(46, 125, 50, 0.7);
  pointer-events: auto;
  cursor: pointer;
  z-index: 5;
}
.target.jump { width: 3.2%; box-shadow: 0 0 8px rgba(46, 125, 50, 0.9); }
</style>
