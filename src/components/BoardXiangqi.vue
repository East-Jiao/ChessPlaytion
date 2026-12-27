<script setup>
// 中国象棋棋盘：网格与棋子共用同一坐标基准（field 8:9，viewBox 0 0 8 9 精确拉伸）
import { computed } from 'vue'
import { session, ui, isMyTurn, sendAction } from '../state/store.js'
import { GAMES } from '../games/registry.js'
import { pieceChar } from '../games/xiangqi/engine.js'

const W = 9, H = 10
const state = computed(() => session.state)
const canAct = computed(() => isMyTurn())


function select(idx) {
  if (!canAct.value) return
  const st = state.value
  const p = st.board[idx]
  const owned = p && p[0] === 'r'
  if (owned) {
    if (ui.selected === idx) { ui.selected = -1; ui.targets = []; return }
    ui.targets = GAMES.xiangqi.engine.legalMovesFrom(st, idx)
    ui.selected = ui.targets.length ? idx : -1
    return
  }
  if (ui.selected >= 0 && ui.targets.some(t => t.to === idx)) {
    sendAction({ from: ui.selected, to: idx })
  }
  ui.selected = -1
  ui.targets = []
}

function pointStyle(i) {
  const x = i % 9, y = (i / 9) | 0
  return { left: `${(x / 8) * 100}%`, top: `${(y / 9) * 100}%` }
}

// 炮/兵位标
const marks = []
for (const [x, y] of [[1, 2], [7, 2], [1, 7], [7, 7], [0, 3], [2, 3], [4, 3], [6, 3], [8, 3], [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]]) {
  marks.push({ x, y, left: x > 0, right: x < 8 })
}
</script>

<template>
  <div v-if="state" class="board-frame xiangqi">
    <div class="field">
      <svg class="grid" viewBox="0 0 8 9" preserveAspectRatio="none" aria-hidden="true">
        <g stroke="#4a3820" stroke-width="0.022">
          <line v-for="y in H" :key="'h' + y" x1="0" :y1="y - 1" :x2="W - 1" :y2="y - 1" />
          <template v-for="x in W" :key="'v' + x">
            <line v-if="x === 1 || x === W" :x1="x - 1" y1="0" :x2="x - 1" :y2="H - 1" />
          <template v-else>
            <line :x1="x - 1" y1="0" :x2="x - 1" y2="4" />
            <line :x1="x - 1" y1="5" :x2="x - 1" :y2="H - 1" />
          </template>
          </template>
          <!-- 九宫斜线 -->
          <line x1="3" y1="0" x2="5" y2="2" />
          <line x1="5" y1="0" x2="3" y2="2" />
          <line x1="3" y1="7" x2="5" y2="9" />
          <line x1="5" y1="7" x2="3" y2="9" />
          <!-- 炮/兵位标 -->
          <g v-for="m in marks" :key="m.x + '-' + m.y">
            <template v-if="m.left">
              <line :x1="m.x - 0.13" :y1="m.y - 0.13" :x2="m.x - 0.045" :y2="m.y - 0.13" />
              <line :x1="m.x - 0.13" :y1="m.y - 0.13" :x2="m.x - 0.13" :y2="m.y - 0.045" />
              <line :x1="m.x - 0.13" :y1="m.y + 0.13" :x2="m.x - 0.045" :y2="m.y + 0.13" />
              <line :x1="m.x - 0.13" :y1="m.y + 0.13" :x2="m.x - 0.13" :y2="m.y + 0.045" />
            </template>
            <template v-if="m.right">
              <line :x1="m.x + 0.13" :y1="m.y - 0.13" :x2="m.x + 0.045" :y2="m.y - 0.13" />
              <line :x1="m.x + 0.13" :y1="m.y - 0.13" :x2="m.x + 0.13" :y2="m.y - 0.045" />
              <line :x1="m.x + 0.13" :y1="m.y + 0.13" :x2="m.x + 0.045" :y2="m.y + 0.13" />
              <line :x1="m.x + 0.13" :y1="m.y + 0.13" :x2="m.x + 0.13" :y2="m.y + 0.045" />
            </template>
          </g>
        </g>
        <!-- 边框：内细线 + 外粗框（画在 0..8/0..9 略外侧，field 留了内边距） -->
        <rect x="0" y="0" width="8" height="9" fill="none" stroke="#4a3820" stroke-width="0.045" />
        <rect x="-0.3" y="-0.3" width="8.6" height="9.6" fill="none" stroke="#3d2d16" stroke-width="0.09" />
        <!-- 楚河汉界 -->
        <text class="river" x="1.55" y="4.62" font-size="0.5">楚 河</text>
        <text class="river" x="5.35" y="4.62" font-size="0.5">漢 界</text>
      </svg>

      <!-- 交叉点点击层 -->
      <button
        v-for="i in W * H" :key="i"
        class="point" type="button" tabindex="-1"
        :style="pointStyle(i - 1)"
        @click="select(i - 1)"
      />

      <!-- 最后一手标记 -->
      <template v-if="state.lastMove">
        <div class="mark from" :style="pointStyle(state.lastMove.from)" />
        <div class="mark to" :style="pointStyle(state.lastMove.to)" />
      </template>

      <!-- 棋子 -->
      <div
        v-for="i in W * H" :key="'p' + i"
        v-show="state.board[i - 1]"
        class="piece" :class="[state.board[i - 1]?.[0] === 'r' ? 'red' : 'black', { sel: ui.selected === i - 1, landed:state.lastMove?.to === i-1 }]"
        :style="pointStyle(i - 1)"
      >{{ state.board[i - 1] ? pieceChar(state.board[i - 1]) : '' }}</div>

      <template v-if="ui.hint">
        <div class="mark hint-from" :style="pointStyle(ui.hint.from)"/>
        <div class="mark hint-to" :style="pointStyle(ui.hint.to)"/>
      </template>
      <!-- 合法落点 -->
      <div
        v-for="t in ui.targets" :key="'t' + t.to"
        class="target" :class="{ cap: state.board[t.to] }"
        :style="pointStyle(t.to)"
      />
    </div>
  </div>
</template>

<style scoped>
.xiangqi {
  width: var(--board);
  background:
    radial-gradient(130% 90% at 28% 16%, rgba(255, 243, 205, 0.5), transparent 55%),
    linear-gradient(158deg, #eccf9b, #ddb277 55%, #c99e5f);
  border: 1px solid #3f2f16;
  border-radius: 12px;
  padding: calc(var(--board) * 0.062) calc(var(--board) * 0.055);
  box-shadow: 0 30px 70px -30px rgba(0, 0, 0, 0.85), inset 0 2px 0 rgba(255, 255, 255, 0.35);
}
/* field 与 viewBox(0 0 8 9) 严格同比例 → 百分比定位与网格线完全重合 */
.field {
  position: relative;
  width: 100%;
  aspect-ratio: 8 / 9;
}
.grid {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  display: block;
}
.river {
  fill: rgba(74, 56, 32, 0.7);
  font-family: 'KaiTi', 'STKaiti', serif;
  letter-spacing: 0.18em;
  font-weight: 700;
}

.point {
  position: absolute;
  width: 11.4%; height: 10.2%;
  transform: translate(-50%, -50%);
  background: none;
  border: none;
  border-radius: 50%;
  padding: 0;
  cursor: pointer;
}

.mark {
  position: absolute;
  width: 10.4%; height: 9.3%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  pointer-events: none;
}
.mark.from { border: 2px solid rgba(90, 60, 20, 0.5); }
.mark.to { box-shadow: 0 0 0 2.5px rgba(200, 120, 30, 0.8) inset; }

.piece {
  position: absolute;
  width: 10.6%; aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', serif;
  font-size: calc(var(--board) * 0.055);
  font-weight: 700;
  pointer-events: none;
  border: 1px solid rgba(70, 48, 18, 0.55);
  transition: box-shadow 0.15s ease;
}
/* 经典棋子质感：木盘 + 描金外圈 + 内环 */
.piece::after {
  content: "";
  position: absolute;
  inset: 7%;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  opacity: 0.75;
  pointer-events: none;
}
.piece.red {
  background: radial-gradient(circle at 33% 27%, #fdf1d5, #ecc98f 58%, #d3a566);
  color: #a52a22;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.4);
  box-shadow: 0 5px 9px -2px rgba(50, 30, 5, 0.6), inset 0 -3px 6px rgba(120, 80, 20, 0.25), inset 0 2px 3px rgba(255, 255, 255, 0.7);
}
.piece.black {
  background: radial-gradient(circle at 33% 27%, #f7e9cb, #dfc493 58%, #c4a067);
  color: #2e2a24;
  box-shadow: 0 5px 9px -2px rgba(50, 30, 5, 0.6), inset 0 -3px 6px rgba(120, 80, 20, 0.25), inset 0 2px 3px rgba(255, 255, 255, 0.7);
}
.piece.sel {
  box-shadow: 0 0 0 2.5px var(--accent), 0 8px 16px -4px rgba(40, 25, 5, 0.75);
}

.target {
  position: absolute;
  width: 3.2%; height: 2.9%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: rgba(46, 125, 50, 0.9);
  box-shadow: 0 0 6px rgba(46, 125, 50, 0.7);
  pointer-events: none;
}
.target.cap {
  width: 9.8%; height: 8.8%;
  background: none;
  border: 2.5px solid rgba(46, 125, 50, 0.9);
}
.piece.landed{animation:settle .28s ease-out}
@keyframes settle{from{transform:translate(-50%,-68%) scale(1.15)}}
</style>
