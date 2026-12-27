<script setup>
import { ref, computed } from 'vue'
import { GAMES, GAME_KEYS } from '../games/registry.js'
import { LEVELS } from '../games/ai.js'
import { app, startAI, showLevels } from '../state/store.js'
import { cleared } from '../state/progress.js'
import PieceArt from './PieceArt.vue'
import Landscape from './Landscape.vue'
import Tools from './Tools.vue'

const size = ref(19)
const count = ref(2)
const level = ref('normal')
const options = computed(()=>app.selected==='go'?{size:size.value}:app.selected==='flight'?{count:count.value}:{})
</script>

<template>
  <main class="lobby">
    <Landscape/>
    <header>
      <Tools/>
      <h1>棋阁<img src="/favicon.svg" alt=""/></h1>
      <div class="english">CHESS PAVILION</div>
    </header>
    <div class="deck" aria-label="选择棋种">
      <button v-for="(key,i) in GAME_KEYS" :key="key" class="card" :aria-pressed="app.selected===key"
        :style="{'--tint':['#c15535','#637f86','#447958','#be812e','#478a9a'][i],'--n':i}"
        @click="app.selected=key">
        <span v-if="app.selected===key" class="tick"><svg viewBox="0 0 20 20"><path d="M4 10L8 14L16 6"/></svg></span>
        <PieceArt :kind="key"/>
        <b>{{GAMES[key].name}}</b>
        <span class="en">{{GAMES[key].en}}</span>
      </button>
    </div>
    <section class="setup">
      <div class="settings">
        <div class="options">
          <div class="option" v-if="app.selected==='flight' || app.selected==='go'">
            <template v-if="app.selected==='flight'">
              <label>对战人数</label>
              <button v-for="n in [2,3,4]" :key="n" :aria-pressed="count===n" @click="count=n">{{n}} 人</button>
            </template>
            <template v-else>
              <label>棋盘大小</label>
              <button v-for="n in [9,13,19]" :key="n" :aria-pressed="size===n" @click="size=n">{{n}} 路</button>
            </template>
          </div>
          <div class="option levels">
            <label>AI 难度</label>
            <button v-for="(l,i) in LEVELS" :key="l.key" :title="l.hint" :aria-pressed="level===l.key" @click="level=l.key">
              <span class="bars" aria-hidden="true"><i v-for="n in 3" :key="n" :style="{height:(4*n+1)+'px',opacity:n<=i+1?1:.22}"/></span>
              {{l.name}}
            </button>
          </div>
        </div>
        <div class="entrances">
          <button class="btn primary start" @click="startAI(app.selected,{...options,level})">
            <svg viewBox="0 0 24 24"><path d="M5 7H19Q21 7 21 9V18Q21 20 19 20H5Q3 20 3 18V9Q3 7 5 7M12 3V7M8 12V15M16 12V15M1 12V15M23 12V15"/></svg>
            AI 挑战
          </button>
          <button v-if="cleared[app.selected]" class="btn start trials" @click="showLevels">
            <svg viewBox="0 0 24 24"><path d="M5 22V3M5 4Q9 1 13 4T21 4V15Q17 18 13 15T5 15"/></svg>
            残局闯关
            <small>{{cleared[app.selected].length}}/50</small>
          </button>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.lobby{width:min(1100px,90vw);margin:0 auto;padding-bottom:max(42px,env(safe-area-inset-bottom))}
header{position:relative;display:grid;justify-items:center;align-content:center;height:clamp(190px,16vw,268px)}
.tools{position:absolute;top:28px;right:0}
h1{position:relative;font:900 clamp(68px,6.8vw,106px)/1.14 var(--serif);letter-spacing:.11em;padding-left:.11em;transform:rotate(-3deg);color:#203933}
h1 img{position:absolute;right:-.29em;top:.09em;width:.28em;transform:rotate(8deg)}
.english,.en{font:600 12px Georgia,serif;letter-spacing:.24em;color:#586e60}
.english{display:flex;gap:14px;align-items:center;margin-top:10px}
.english:before,.english:after{content:'';width:40px;height:1px;background:linear-gradient(90deg,transparent,#94764b)}
.english:after{transform:rotate(180deg)}
.deck{display:grid;grid-template-columns:repeat(5,1fr);gap:clamp(10px,1.4vw,20px)}
.card,.setup{border:1px solid #d4cbb7;border-radius:18px;background:#fffdf6;box-shadow:0 10px 30px -16px #57442550,0 2px 3px #5744250b}
.card{position:relative;padding:18px 7px 25px;transition:transform .32s,box-shadow .32s;background:linear-gradient(145deg,#fffef9 25%,#faf7ec);animation:enter .5s calc(.06s * var(--n)) backwards}
.card[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1.5px var(--accent),0 10px 30px -14px #a43a2755;background:linear-gradient(#fff8ee,#fffdf5)}
.card[aria-pressed=true] b{color:var(--accent)}
.art{color:var(--tint);margin:auto;width:95%}
@media(hover:hover){.card:hover{transform:translateY(-5px);box-shadow:0 14px 24px #37251322}.card:hover .art{transform:translateY(-4px) scale(1.06)}}
.card b{display:block;font:700 clamp(19px,1.95vw,28px)/1.3 var(--serif);letter-spacing:.06em;margin:9px 0 4px}
.en{font-size:11px;letter-spacing:.16em;text-transform:uppercase}
.tick{position:absolute;top:12px;right:12px;color:white;display:grid;place-items:center;background:var(--accent);border-radius:50%;width:23px;height:23px;animation:enter .25s}
:is(.tick,.start) svg{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.tick svg{width:72%;stroke-width:2.6}
.setup{margin:28px auto 0;padding:0 34px;animation:enter .5s .23s backwards}
.entrances{display:flex;gap:14px;align-items:stretch}
.start svg{width:21px;flex-shrink:0}
.start.trials{color:var(--jade);background:#f1f6ee;border:1px solid #96ad99}
.trials small{font:600 13px Georgia,serif;letter-spacing:.03em}
.settings,.option,.option button,.start{display:flex;align-items:center}
.settings{padding:26px 0;gap:20px;justify-content:space-between;animation:enter .28s}
.options{display:grid;gap:14px}
.option{gap:10px}
.option label{font-size:15px;margin-right:12px;color:#55615a;font-weight:bold;min-width:62px}
.option button{padding:11px 20px;border:1px solid var(--line);border-radius:10px;justify-content:center;min-width:95px;gap:9px;font-size:16px;transition:.2s}
.option button:hover{background:#eeeadd}
.option button[aria-pressed=true]{color:#fbf8ec;background:var(--jade);border-color:var(--jade)}
.bars{display:flex;gap:2px;align-items:flex-end}
.bars i{width:3px;background:currentColor;border-radius:1px}
.start{font:700 20px var(--serif);letter-spacing:.09em;justify-content:center;gap:10px;min-height:56px;min-width:185px}
.start svg{transition:transform .25s}
.start:hover svg{transform:translateX(6px)}
@media(max-width:1030px){
.settings{flex-direction:column;gap:18px}
.options,.entrances{width:100%}
.start{flex:1}
.option button{flex:1}
}
@media(max-width:800px){
.lobby{width:93vw}
.setup{padding:0 20px}
.option button{padding:10px 12px;min-width:74px}
}
@media(max-width:660px){
header{height:150px}
.tools{top:9px;right:0;transform:scale(.86);transform-origin:top right}
h1{font-size:54px;margin-top:33px}
.english{font-size:9px;gap:7px}
.deck{grid-template-columns:repeat(6,1fr);gap:9px}
.card{grid-column:span 2;padding:6px 0 10px;border-radius:13px}
.card:nth-child(4){grid-column:2/span 2}
.card b{font-size:17px;margin:2px 0 0}
.en{font-size:8px}
.art{max-width:118px;width:92%}
.tick{width:16px;height:16px;top:6px;right:6px}
.setup{margin-top:16px;padding:0 14px}
.settings{flex-direction:column;gap:16px;padding:17px 0}
.options,.start{width:100%}
.entrances{gap:9px}
.start{font-size:17px;letter-spacing:0;min-height:49px;min-width:0;padding:10px 3px;gap:6px}
.start svg{width:17px}
.trials small{font-size:11px}
.option{gap:6px}
.option label{font-size:13px;margin:0;min-width:55px}
.option button{flex:1;min-width:0;font-size:14px;gap:5px;padding:10px 0}
.bars{gap:1px}
}
@media(max-width:360px){.bars,.trials svg{display:none}}
</style>
