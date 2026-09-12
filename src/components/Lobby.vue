<script setup>
import { ref } from 'vue'
import { GAMES, GAME_KEYS } from '../games/registry.js'
import { LEVELS } from '../games/ai.js'
import { startLocal, startAI, createRoom, joinRoom } from '../state/store.js'

const selected = ref(GAME_KEYS[0])
const goSize = ref(19)
const checkersCount = ref(2)
const aiLevel = ref('normal')
const joinCode = ref('')
const joinError = ref('')

function currentOptions() {
  if (selected.value === 'go') return { size: goSize.value }
  if (selected.value === 'checkers') return { count: checkersCount.value }
  return {}
}
function play() {
  startLocal(selected.value, currentOptions())
}
function aiGame() {
  startAI(selected.value, { ...currentOptions(), level: aiLevel.value })
}
function host() {
  const opts = currentOptions()
  // 联机房间只有两个座位：跳棋多人仅限本地/AI
  if (selected.value === 'checkers') opts.count = 2
  createRoom(selected.value, opts)
}
function join() {
  joinError.value = ''
  const clean = joinCode.value.trim().toUpperCase()
  if (clean.length !== 4) { joinError.value = '房间码为 4 位'; return }
  joinRoom(clean)
}
</script>

<template>
  <div class="lobby">
    <header class="hero">
      <div class="orn">♟ ♞ ♛ ♘</div>
      <h1>棋 阁</h1>
      <p class="sub">CHESS PAVILION · 六棋一阁，与友对弈</p>
    </header>

    <section class="pick">
      <h2>— 选择棋种 —</h2>
      <div class="cards">
        <button
          v-for="(key, idx) in GAME_KEYS" :key="key"
          class="card" :class="['card-' + key, { on: selected === key }]"
          type="button" @click="selected = key"
        >
          <span class="mini" aria-hidden="true">
            <i v-for="n in 9" :key="n" />
          </span>
          <b>{{ GAMES[key].name }}</b>
          <i class="en">{{ GAMES[key].en }}</i>
          <span class="desc">{{ GAMES[key].desc }}</span>
        </button>
      </div>
    </section>

    <section class="mode">
      <div class="opts" v-if="selected === 'go'">
        <span class="lab">棋盘</span>
        <button v-for="s in [19, 13, 9]" :key="s" class="btn size" :class="{ on: goSize === s }" @click="goSize = s">
          {{ s }} 路</button>
      </div>
      <div class="opts" v-if="selected === 'checkers'">
        <span class="lab">人数</span>
        <button v-for="n in [2, 3, 4, 6]" :key="n" class="btn size" :class="{ on: checkersCount === n }" @click="checkersCount = n">
          {{ n }} 人</button>
        <span class="sub-lab">联机固定 2 人</span>
      </div>

      <div class="actions">
        <div class="vs-row">
          <button class="btn primary big" @click="play">
            <b>本地对战</b><i>同屏轮流 · 可悔棋</i>
          </button>
          <button class="btn big ai-btn" @click="aiGame">
            <b>AI 对战</b><i>{{ LEVELS.find(l => l.key === aiLevel)?.hint }} · 你执先手</i>
          </button>
        </div>
        <div class="levels">
          <span class="lab">AI 难度</span>
          <button
            v-for="l in LEVELS" :key="l.key"
            class="btn size lv" :class="{ on: aiLevel === l.key, master: l.key === 'master' }"
            :title="l.hint" @click="aiLevel = l.key"
          >{{ l.name }}</button>
        </div>
        <div class="or"><i></i><span>联 机 对 战</span><i></i></div>
        <button class="btn big host-btn" @click="host">创建房间</button>
        <div class="join">
          <input class="input" v-model="joinCode" maxlength="4" placeholder="输入房间码" @keyup.enter="join" />
          <button class="btn primary big join-btn" @click="join">加入房间</button>
        </div>
        <p v-if="joinError" class="err">{{ joinError }}</p>
        <p class="tip">创建房间后把 4 位房间码或邀请链接发给朋友即可联机 · 支持断线重连</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.lobby { width: min(900px, 92vw); margin: 0 auto; padding: 52px 0 90px; }
.hero { text-align: center; padding: 24px 0 8px; }
.orn { font-size: 15px; letter-spacing: 1.2em; text-indent: 1.2em; color: rgba(232, 176, 75, 0.55); }
.hero h1 {
  margin-top: 6px;
  font-size: 46px;
  letter-spacing: 0.5em;
  text-indent: 0.5em;
  background: linear-gradient(180deg, #f4e3b6, #d9ab55);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.sub { margin-top: 12px; font-size: 12px; letter-spacing: 0.42em; color: var(--ink-dim); }

.pick { margin-top: 48px; }
.pick h2 { font-size: 13px; font-weight: 400; color: var(--ink-dim); margin-bottom: 18px; text-align: center; letter-spacing: 0.3em; }
.cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; }
.card {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--line);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.055), rgba(255, 255, 255, 0.02));
  border-radius: var(--radius);
  padding: 24px 12px 20px;
  color: var(--ink);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.card::before {
  content: "";
  position: absolute;
  top: 0; left: 20%; right: 20%;
  height: 2px;
  border-radius: 0 0 3px 3px;
  background: linear-gradient(90deg, transparent, var(--accent), transparent);
  opacity: 0;
  transition: opacity 0.2s ease;
}
.card:hover { transform: translateY(-4px); border-color: rgba(232, 176, 75, 0.45); }
.card.on { border-color: rgba(232, 176, 75, 0.65); box-shadow: 0 14px 34px -16px rgba(232, 176, 75, 0.4); }
.card.on::before { opacity: 1; }

/* 迷你棋盘示意（纯 CSS） */
.mini {
  width: 64px; height: 64px;
  margin-bottom: 10px;
  border-radius: 8px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  gap: 2px;
  padding: 5px;
  background: #2c303a;
  border: 1px solid var(--line);
  transform: rotate(45deg) scale(0.82);
  box-shadow: 0 6px 16px -8px rgba(0, 0, 0, 0.8);
}
.mini i { border-radius: 2px; background: rgba(255, 255, 255, 0.05); }
.card-xiangqi .mini i:nth-child(odd) { background: rgba(232, 176, 75, 0.4); }
.card-chess .mini { background: #a97c52; }
.card-chess .mini i:nth-child(even) { background: #ecd6ab; }
.card-chess .mini i:nth-child(odd) { background: #b98d63; }
.card-go .mini { background: #dcaf6e; }
.card-go .mini i { background: transparent; border: 1px solid rgba(74, 56, 32, 0.5); border-radius: 50%; }
.card-gomoku .mini { background: #dcaf6e; }
.card-gomoku .mini i { background: transparent; border: 1px solid rgba(74, 56, 32, 0.5); border-radius: 50%; }
.card-gomoku .mini i:nth-child(1), .card-gomoku .mini i:nth-child(5), .card-gomoku .mini i:nth-child(9) { background: radial-gradient(circle at 33% 30%, #555, #111); }
.card-gomoku .mini i:nth-child(3), .card-gomoku .mini i:nth-child(7) { background: radial-gradient(circle at 33% 30%, #fff, #c9c9c9); }

.card-jungle .mini { background: #9ec27a; }
.card-jungle .mini i:nth-child(2) { background: #3f83c4; }
.card-jungle .mini i:nth-child(4) { background: rgba(255, 255, 255, 0.75); }
.card-jungle .mini i:nth-child(5) { background: radial-gradient(circle at 33% 30%, #ffd66e, #d99a1e); }
.card-jungle .mini i:nth-child(6) { background: rgba(255, 255, 255, 0.75); }
.card-jungle .mini i:nth-child(8) { background: #cf5b4e; }

.card-checkers .mini { background: #e8e3d6; }
.card-checkers .mini i { background: transparent; border: 1px solid rgba(74, 56, 32, 0.4); border-radius: 50%; }
.card-checkers .mini i:nth-child(1), .card-checkers .mini i:nth-child(2), .card-checkers .mini i:nth-child(4) { background: #cf5b4e; border: none; }
.card-checkers .mini i:nth-child(6), .card-checkers .mini i:nth-child(8), .card-checkers .mini i:nth-child(9) { background: #35597e; border: none; }

.card b { font-size: 17px; letter-spacing: 0.16em; }
.card .en { font-style: normal; font-size: 10px; letter-spacing: 0.32em; color: var(--accent); text-transform: uppercase; }
.card .desc { font-size: 12px; color: var(--ink-dim); }

.mode { margin-top: 44px; text-align: center; }
.opts { display: flex; justify-content: center; align-items: center; gap: 10px; margin-bottom: 18px; flex-wrap: wrap; }
.sub-lab { font-size: 11px; color: var(--ink-dim); opacity: 0.75; }
.lab { font-size: 14px; color: var(--ink-dim); }
.btn.size.on { border-color: var(--accent); color: var(--accent); }
.levels {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
}
.levels .lab { font-size: 13px; margin-right: 4px; }
.btn.lv { padding: 7px 16px; font-size: 13px; letter-spacing: 0.12em; }
.btn.lv.master.on { border-color: #e0654f; color: #e8896f; }

.actions { max-width: 520px; margin: 0 auto; }
.vs-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.btn.big {
  padding: 13px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.btn.big b { font-size: 15px; letter-spacing: 0.2em; }
.btn.big i { font-style: normal; font-size: 11px; color: var(--ink-dim); letter-spacing: 0.08em; }
.btn.primary.big i { color: rgba(60, 47, 18, 0.75); }
.ai-btn:hover { border-color: rgba(140, 180, 255, 0.5); }
.host-btn { width: 100%; }

.or {
  display: flex; align-items: center; gap: 14px;
  color: var(--ink-dim); font-size: 12px; letter-spacing: 0.3em;
  margin: 20px 0;
}
.or i { flex: 1; height: 1px; background: var(--line); }
.join { display: flex; gap: 10px; margin-top: 12px; }
.join .input { letter-spacing: 0.4em; text-align: center; }
.join-btn { flex: 1; flex-direction: row; }
.err { margin-top: 10px; color: var(--danger); font-size: 13px; }
.tip { margin-top: 18px; font-size: 12px; color: var(--ink-dim); line-height: 1.7; letter-spacing: 0.05em; }

@media (max-width: 680px) {
  .cards { grid-template-columns: repeat(2, 1fr); }
  .vs-row { grid-template-columns: 1fr; }
}
</style>
