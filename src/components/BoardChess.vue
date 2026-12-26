<script setup>
// 国际象棋棋盘：优先使用 /img/chess/*.svg 贴图（Cburnett 标准），缺图自动回退 Unicode 字形
import { computed, ref } from 'vue'
import { session, ui, isMyTurn, sendAction } from '../state/store.js'
import { GAMES } from '../games/registry.js'

const base = import.meta.env.BASE_URL
const state = computed(() => session.state)
const canAct = computed(() => !state.value.over && (session.mode === 'local' || isMyTurn()))

const PIECE_NAME = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' }
const GLYPH = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
}
const broken = ref(new Set())
function imgSrc(p) { return `${import.meta.env.BASE_URL}img/chess/${p[0] === 'w' ? 'white' : 'black'}-${PIECE_NAME[p[1]]}.svg` }
function onImgError(p) { broken.value.add(p) }

const FILES = 'abcdefgh'
function coordStyle(i) {
  const x = i % 8, y = (i / 8) | 0
  return { left: `${x * 12.5}%`, top: `${y * 12.5}%` }
}
function sqName(i) { return FILES[i % 8] + (8 - ((i / 8) | 0)) }

function select(i) {
  if (!canAct.value) return
  const st = state.value
  const p = st.board[i]
  const owned = p && (session.mode === 'local' ? (p[0] === 'w' ? 1 : 2) === st.turn : (p[0] === 'w' ? 1 : 2) === session.seat)
  if (owned) {
    if (ui.selected === i) { ui.selected = -1; ui.targets = []; return }
    ui.targets = GAMES.chess.engine.legalMovesFrom(st, i)
    ui.selected = ui.targets.length ? i : -1
    return
  }
  const hit = ui.targets.find(t => t.to === i)
  if (ui.selected >= 0 && hit) {
    if (hit.flag === 'promo') ui.promoFor = { from: ui.selected, to: i }
    else sendAction({ from: ui.selected, to: i })
  }
  ui.selected = -1
  ui.targets = []
}

const PROMOS = [
  { p: 'q', label: '后', glyph: '♕' },
  { p: 'r', label: '车', glyph: '♖' },
  { p: 'b', label: '象', glyph: '♗' },
  { p: 'n', label: '马', glyph: '♘' },
]
const brokenPromo = ref({})
function onPromoImgError(p) { brokenPromo.value = { ...brokenPromo.value, [p]: true } }
function choosePromo(p) {
  if (ui.promoFor) sendAction({ ...ui.promoFor, promo: p })
  ui.promoFor = null
}
function sideOf(i) {
  // (x + y) 偶数 = 浅色
  const x = i % 8, y = (i / 8) | 0
  return (x + y) % 2 === 0 ? 'light' : 'dark'
}
const showFiles = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const showRanks = [8, 7, 6, 5, 4, 3, 2, 1]
</script>

<template>
  <div v-if="state" class="board-frame chessboard">
    <div
      v-for="i in 64" :key="'sq' + i"
      class="sq" :class="sideOf(i - 1)"
      :style="coordStyle(i - 1)"
      @click="select(i - 1)"
    >
      <span v-if="i === 1" class="rank-label">{{ showRanks[0] }}</span>
      <span v-if="(i - 1) % 8 === 0 && i > 8" class="rank-label">{{ showRanks[(i - 1) / 8] }}</span>
      <span v-if="i > 56" class="file-label">{{ showFiles[(i - 1) % 8] }}</span>
    </div>

    <template v-if="state.lastMove">
      <div class="hl last" :style="coordStyle(state.lastMove.from)" />
      <div class="hl last" :style="coordStyle(state.lastMove.to)" />
    </template>

    <div
      v-for="i in 64" :key="'pc' + i"
      v-show="state.board[i - 1]"
      class="piece" :class="{ landed:state.lastMove?.to === i-1, sel: ui.selected === i - 1 }"
      :style="coordStyle(i - 1)"
      @click="select(i - 1)"
    >
      <img
        v-if="state.board[i - 1] && !broken.has(state.board[i - 1])"
        :src="imgSrc(state.board[i - 1])"
        :alt="state.board[i - 1]"
        draggable="false"
        @error="onImgError(state.board[i - 1])"
      />
      <span v-else class="glyph" :class="state.board[i - 1]?.[0]">{{ GLYPH[state.board[i - 1]] }}</span>
    </div>

    <div
      v-for="t in ui.targets" :key="'t' + t.to"
      class="target" :class="{ cap: t.capture }"
      :style="coordStyle(t.to)"
    />

    <!-- 升变选择 -->
    <div v-if="ui.promoFor" class="promo-mask" @click.self="ui.promoFor = null">
      <div class="promo">
        <p>选择升变棋子</p>
        <div class="row">
          <button v-for="o in PROMOS" :key="o.p" class="opt" @click="choosePromo(o.p)">
            <img
              v-if="!brokenPromo[o.p]"
              :src="`${base}img/chess/${state.turn === 1 ? 'white' : 'black'}-${PIECE_NAME[o.p.toUpperCase()]}.svg`"
              :alt="o.label"
              @error="onPromoImgError(o.p)"
            />
            <span v-else class="glyph" :class="state.turn === 1 ? 'w' : 'b'">{{ o.glyph }}</span>
            <i>{{ o.label }}</i>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chessboard {
  width: var(--board);
  aspect-ratio: 1;
  border: 8px solid #4e3820;
  border-radius: 6px;
  background: #b58863;
  overflow: hidden;
  box-shadow: 0 26px 60px -26px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.25);
}
.sq {
  position: absolute;
  width: 12.5%; height: 12.5%;
  cursor: pointer;
}
.sq.light { background: linear-gradient(135deg, #fbf2d8, #eadcbe); }
.sq.dark { background: linear-gradient(135deg, #779689, #5a796e); }

.rank-label, .file-label {
  position: absolute;
  font-size: calc(var(--board) * 0.018);
  font-weight: 700;
  color: rgba(60, 42, 20, 0.8);
  pointer-events: none;
}
.rank-label { top: 3px; left: 4px; }
.file-label { bottom: 2px; right: 5px; }

.hl {
  position: absolute;
  width: 12.5%; height: 12.5%;
  pointer-events: none;
}
.hl.last { background: rgba(255, 220, 90, 0.42); }

.piece {
  position: absolute;
  width: 12.5%; height: 12.5%;
  display: grid;
  place-items: center;
  pointer-events: none;
}
.piece.sel { background: radial-gradient(circle, rgba(232, 176, 75, 0.55), transparent 70%); }
.piece img {
  width: 88%; height: 88%;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.4));
  pointer-events: none;
}
.glyph { font-size: calc(var(--board) * 0.085); line-height: 1; }
.glyph.w { color: #fafafa; text-shadow: 0 0 2px #000, 0 1px 3px rgba(0,0,0,.6); }
.glyph.b { color: #1f1f1f; text-shadow: 0 0 2px rgba(255,255,255,.35); }

.target {
  pointer-events:none;
  position: absolute;
  width: 4%; height: 4%;
  transform: translate(106.25%, 106.25%);
  border-radius: 50%;
  background: rgba(60, 145, 70, 0.8);
  box-shadow: 0 0 6px rgba(60, 145, 70, 0.6);
  cursor: pointer;
}
.target.cap {
  width: 11%; height: 11%;
  transform: translate(7%, 7%);
  background: none;
  border: 3px solid rgba(60, 145, 70, 0.85);
  border-radius: 50%;
}

.promo-mask {
  position: absolute;
  inset: 0;
  background: rgba(10, 10, 10, 0.55);
  display: grid;
  place-items: center;
  z-index: 5;
}
.promo {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 18px 22px;
  text-align: center;
}
.promo p { font-size: 14px; color: var(--ink-dim); margin-bottom: 12px; letter-spacing: 0.1em; }
.row { display: flex; gap: 10px; }
.opt {
  width: min(15vw,68px);
  padding: 8px 0 6px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--ink);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.opt:hover { border-color: var(--accent); }
.opt img { width: 44px; height: 44px; }
.opt i { font-style: normal; font-size: 12px; color: var(--ink-dim); }
.piece.landed img{animation:settle .3s ease-out}
@keyframes settle{from{transform:scale(1.18) translateY(-12%)}}
</style>
