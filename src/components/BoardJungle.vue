<script setup>
// 斗兽棋棋盘：7×9 格子制棋盘（SVG 网格线 + 格心对齐）+ 河流/陷阱/兽穴地形 + 动物棋子（emoji 字形）
import { computed } from 'vue'
import { session, ui, isMyTurn, sendAction } from '../state/store.js'
import { GAMES } from '../games/registry.js'

const W = 7, H = 9
const state = computed(() => session.state)
const canAct = computed(() => !state.value.over && (session.mode === 'local' || isMyTurn()))

const ANIMAL = { 8: '🐘', 7: '🦁', 6: '🐅', 5: '🐆', 4: '🐺', 3: '🐕', 2: '🐈', 1: '🐀' }
const CN = { 8: '象', 7: '狮', 6: '虎', 5: '豹', 4: '狼', 3: '狗', 2: '猫', 1: '鼠' }

// ── 格心坐标：网格区占 left 7%..93%、top 5.5%..94.5%，每格宽 86/7、高 89/9 ──
const GX = 7, GY = 5.5, GW = 86, GH = 89
const cellW = GW / W, cellH = GH / H
function posStyle(i) {
  const x = i % W, y = (i / W) | 0
  return { left: `${GX + ((x + 0.5) / W) * GW}%`, top: `${GY + ((y + 0.5) / H) * GH}%` }
}
/** 地形块：铺满整格（留 2% 缝隙露出网格） */
function tileStyle(i) {
  const x = i % W, y = (i / W) | 0
  return {
    left: `${GX + (x / W) * GW + cellW * 0.02}%`,
    top: `${GY + (y / H) * GH + cellH * 0.02}%`,
    width: `${cellW * 0.96}%`,
    height: `${cellH * 0.96}%`,
  }
}

const RIVER_IDX = []
for (const y of [3, 4, 5]) for (const x of [1, 2, 4, 5]) RIVER_IDX.push(y * W + x)
const TRAPS = [
  { i: 0 * W + 2, owner: 2 }, { i: 0 * W + 4, owner: 2 }, { i: 1 * W + 3, owner: 2 },
  { i: 8 * W + 2, owner: 1 }, { i: 8 * W + 4, owner: 1 }, { i: 7 * W + 3, owner: 1 },
]
const DEN = { red: 0 * W + 3, blue: 8 * W + 3 }

function select(idx) {
  if (!canAct.value) return
  const st = state.value
  const p = st.board[idx]
  const side = p ? (p[0] === 'b' ? 1 : 2) : 0
  const owned = p && (session.mode === 'local' ? side === st.turn : side === session.seat)
  if (owned) {
    if (ui.selected === idx) { ui.selected = -1; ui.targets = []; return }
    ui.targets = GAMES.jungle.engine.legalMovesFrom(st, idx)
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
  <div v-if="state" class="board-frame jungle">
    <!-- 棋格网格 -->
    <svg class="grid" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" aria-hidden="true">
      <g stroke="rgba(58, 74, 36, 0.85)" stroke-width="0.022" fill="none">
        <line v-for="n in (W + 1)" :key="'v' + n" :x1="n - 1" y1="0" :x2="n - 1" :y2="H" />
        <line v-for="n in (H + 1)" :key="'h' + n" x1="0" :y1="n - 1" :x2="W" :y2="n - 1" />
      </g>
      <rect x="0" y="0" :width="W" :height="H" fill="none" stroke="rgba(48, 60, 28, 0.9)" stroke-width="0.06" />
    </svg>

    <!-- 地形层 -->
    <div
      v-for="r in RIVER_IDX" :key="'rv' + r"
      class="terrain river" :style="tileStyle(r)"
    ><i>≈</i></div>
    <div v-for="(t, k) in TRAPS" :key="'tp' + k" class="terrain trap" :class="t.owner === 1 ? 'own1' : 'own2'" :style="tileStyle(t.i)">✕</div>
    <div class="terrain den den2" :style="tileStyle(DEN.red)">穴</div>
    <div class="terrain den den1" :style="tileStyle(DEN.blue)">穴</div>

    <!-- 点击层 -->
    <button
      v-for="i in W * H" :key="'pt' + i"
      class="point" type="button" tabindex="-1"
      :style="tileStyle(i - 1)"
      @click="select(i - 1)"
    />

    <!-- 最后一手标记 -->
    <template v-if="state.lastMove">
      <div class="mark from" :style="posStyle(state.lastMove.from)" />
      <div class="mark to" :style="posStyle(state.lastMove.to)" />
    </template>

    <!-- 棋子 -->
    <div
      v-for="i in W * H" :key="'pc' + i"
      v-show="state.board[i - 1]"
      class="piece" :class="[state.board[i - 1]?.[0] === 'b' ? 'blue' : 'red', { sel: ui.selected === i - 1 }]"
      :style="posStyle(i - 1)"
    >
      <span class="face">{{ ANIMAL[state.board[i - 1]?.[1]] }}</span>
      <span class="rank">{{ CN[state.board[i - 1]?.[1]] }}</span>
    </div>

    <!-- 合法落点 -->
    <div
      v-for="t in ui.targets" :key="'t' + t.to"
      class="target" :class="{ cap: state.board[t.to] }"
      :style="posStyle(t.to)"
      @click="select(t.to)"
    />
  </div>
</template>

<style scoped>
.jungle {
  width: calc(var(--board) * 0.9);
  aspect-ratio: 7 / 9;
  background:
    radial-gradient(130% 95% at 30% 16%, rgba(224, 248, 190, 0.5), transparent 55%),
    linear-gradient(158deg, #c3d99e, #a3bf7f 55%, #88a668);
  border: 1px solid #4c5e34;
  border-radius: 12px;
  box-shadow: 0 26px 60px -26px rgba(0, 0, 0, 0.85), inset 0 2px 0 rgba(255, 255, 255, 0.3);
  position: relative;
}
.grid {
  position: absolute;
  left: 7%; top: 5.5%;
  width: 86%; height: 89%;
  overflow: visible;
}

.point {
  position: absolute;
  transform: translate(0, 0);
  background: none;
  border: none;
  border-radius: 4px;
  padding: 0;
  cursor: pointer;
  z-index: 3;
}
.terrain {
  position: absolute;
  display: grid;
  place-items: center;
  font-size: calc(var(--board) * 0.028);
  pointer-events: none;
  z-index: 1;
  border-radius: 4px;
}
.river {
  background: linear-gradient(160deg, #85c8ec, #4d9fd6 70%, #3f8ec6);
  border: 1px solid rgba(30, 90, 130, 0.55);
  color: rgba(255, 255, 255, 0.8);
}
.river i { font-style: normal; font-weight: 700; font-size: calc(var(--board) * 0.032); }
.trap {
  border: 2px dashed rgba(90, 70, 30, 0.75);
  color: rgba(90, 70, 30, 0.85);
  font-weight: 700;
  background: rgba(255, 244, 200, 0.4);
}
.trap.own1 { border-color: rgba(190, 80, 60, 0.85); color: rgba(170, 60, 45, 0.95); }
.trap.own2 { border-color: rgba(50, 90, 150, 0.85); color: rgba(45, 80, 140, 0.95); }
.den {
  border-radius: 50%;
  background: radial-gradient(circle at 40% 32%, #6b5335, #40301a 70%);
  color: #f2d9a0;
  font-family: 'KaiTi', serif;
  font-weight: 800;
  border: 2px solid rgba(240, 214, 150, 0.55);
  box-shadow: inset 0 3px 8px rgba(0, 0, 0, 0.6);
}
.den1 { outline: 2px solid rgba(50, 90, 150, 0.55); outline-offset: 1px; }
.den2 { outline: 2px solid rgba(190, 80, 60, 0.55); outline-offset: 1px; }

.mark {
  position: absolute;
  width: 11%; aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  pointer-events: none;
  z-index: 2;
}
.mark.from { border: 2px solid rgba(90, 60, 20, 0.5); }
.mark.to { box-shadow: 0 0 0 2.5px rgba(200, 120, 30, 0.85) inset; }

.piece {
  position: absolute;
  width: 11.6%; aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  display: grid;
  place-items: center;
  pointer-events: none;
  z-index: 4;
  transition: box-shadow 0.15s ease;
}
.face {
  font-size: calc(var(--board) * 0.052);
  line-height: 1;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35));
}
.rank {
  position: absolute;
  right: -3%;
  bottom: -3%;
  width: 44%;
  aspect-ratio: 1;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: calc(var(--board) * 0.018);
  font-family: 'KaiTi', serif;
  font-weight: 800;
  color: #fff;
}
.piece.blue {
  background: radial-gradient(circle at 33% 27%, #9fc6ec, #5586bb 62%, #33598a);
  border: 1.5px solid #24466e;
  box-shadow: 0 5px 9px -2px rgba(20, 35, 60, 0.65), inset 0 2px 3px rgba(255, 255, 255, 0.5);
}
.piece.blue .rank { background: #2c4d78; }
.piece.red {
  background: radial-gradient(circle at 33% 27%, #f4b8a4, #cd684e 62%, #9e3d29);
  border: 1.5px solid #7c2c1c;
  box-shadow: 0 5px 9px -2px rgba(80, 20, 10, 0.6), inset 0 2px 3px rgba(255, 255, 255, 0.45);
}
.piece.red .rank { background: #973723; }
.piece.sel {
  box-shadow: 0 0 0 2.5px var(--accent), 0 8px 16px -4px rgba(40, 25, 5, 0.75);
}

.target {
  position: absolute;
  width: 4.4%; aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: rgba(46, 125, 50, 0.9);
  box-shadow: 0 0 6px rgba(46, 125, 50, 0.7);
  pointer-events: auto;
  cursor: pointer;
  z-index: 5;
}
.target.cap {
  width: 10.6%; aspect-ratio: 1;
  background: none;
  border: 2.5px solid rgba(46, 125, 50, 0.95);
}
</style>
