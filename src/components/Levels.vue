<script setup>
import { computed } from 'vue'
import { app, leaveToLobby, startPuzzle } from '../state/store.js'
import { cleared, firstUnsolved, progress } from '../state/progress.js'
import { packs, puzzleKeys } from '../puzzles/index.js'
import { GAMES } from '../games/registry.js'
import Landscape from './Landscape.vue'
import PieceArt from './PieceArt.vue'
import Tools from './Tools.vue'

const levels=computed(()=>packs[app.selected])
const done=computed(()=>cleared[app.selected])
const next=computed(()=>firstUnsolved(app.selected))
const unit=computed(()=>app.selected==='go'?'手':'步')
const total=computed(()=>Object.values(cleared).reduce((n,a)=>n+a.length,0))
const number=i=>String(i+1).padStart(2,'0')
</script>

<template>
  <main class="levels">
    <Landscape/>
    <header>
      <button class="btn back" @click="leaveToLobby">‹ 大厅</button>
      <h1>残局闯关</h1>
      <Tools/>
    </header>
    <section>
      <nav aria-label="选择残局棋种">
        <button v-for="key in puzzleKeys" :key="key" :aria-pressed="app.selected===key" @click="app.selected=key">
          {{GAMES[key].name}} <small>{{cleared[key].length}} / 50</small>
        </button>
      </nav>
      <div class="intro">
        <PieceArt :kind="app.selected"/>
        <div class="summary">
          <h2>{{app.selected==='go'?'连续打吃':'连续将军'}}</h2>
          <p>{{app.selected==='go'?'执黑追击，提掉标记的白棋。':'你执'+GAMES[app.selected].players[0]+'，每步将军，直至将死。'}}</p>
          <div class="track"><div :style="{width:done.length*2+'%'}"/></div>
        </div>
        <button class="btn primary" @click="startPuzzle(Math.max(0,next))">
          {{next<0?'全部通关 · 从头再练':(done.length?'继续':'开始')+'第 '+(next+1)+' 关'}}　→
        </button>
      </div>
      <div class="grid" :key="app.selected">
        <button v-for="(p,i) in levels" :key="i" class="level" :class="{done:done.includes(i),next:next===i}" :aria-label="'第'+(i+1)+'关，'+p.limit+unit+(done.includes(i)?'，已通关':'')" @click="startPuzzle(i)">
          <strong>{{number(i)}}</strong>
          <span>{{p.limit}} {{unit}}</span>
          <svg v-if="done.includes(i)" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8L6 11L13 4" fill="none" stroke="currentColor" stroke-width="2"/></svg>
        </button>
      </div>
      <footer><b>总进度　{{total}} / 150</b><span>{{progress.persistent?'任选关卡 · 进度保存在本机':'当前环境只保留本次进度'}}</span></footer>
    </section>
  </main>
</template>

<style scoped>
.levels{width:min(918px,94vw);margin:auto;padding:20px 0 max(30px,env(safe-area-inset-bottom))}
header,nav,.intro,footer{display:flex;align-items:center;justify-content:space-between}
header{height:82px;position:relative}
h1{position:absolute;left:50%;transform:translateX(-50%);font:700 40px var(--serif);letter-spacing:.12em}
.back{border-radius:40px;padding:7px 18px}
section{background:var(--panel);border:1px solid #d4cbb7;border-radius:20px;box-shadow:0 16px 46px -22px #51463747;padding:0 34px}
nav{border-bottom:1px solid var(--line)}
nav button{flex:1;display:flex;align-items:center;justify-content:center;gap:9px;padding:18px 0;color:var(--ink-dim);font:700 21px var(--serif);border-bottom:3px solid transparent}
nav button[aria-pressed=true]{color:var(--accent);border-color:currentColor}
small{font:14px Georgia,serif}
.intro{gap:16px;padding:18px 0}
.intro .art{width:110px;color:var(--jade)}
.summary{flex:1}
h2{font:700 23px var(--serif);margin-bottom:6px}
p,footer{color:var(--ink-dim);font-size:14px}
.track{width:min(350px,90%);height:5px;border-radius:5px;background:#eae5d7;margin-top:12px;overflow:hidden}
.track div{background:var(--jade);height:100%;transition:width .3s}
.grid{display:grid;grid-template-columns:repeat(10,1fr);gap:10px;animation:enter .3s}
.level{position:relative;display:grid;place-content:center;gap:4px;height:clamp(62px,9vh,78px);border:1px solid var(--line);border-radius:12px;background:linear-gradient(135deg,#fffcf4,#f7f3e9);transition:.2s}
.level strong{font:600 23px Georgia,serif}
.level span{font-size:12px;opacity:.8}
.level.done{background:var(--jade);color:white;border-color:var(--jade)}
.level svg{width:16px;position:absolute;top:3px;right:3px;color:#ffc784}
.level.next,.level:hover{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);color:var(--accent);background:#fff3e7}
.level:hover{transform:translateY(-2px)}
footer{padding:22px 0}
@media(max-width:700px){
.levels{padding-top:4px}
header{height:64px}
h1{font-size:23px;letter-spacing:.02em;left:46%}
.tools{transform:scale(.78);transform-origin:right}
.back{font-size:14px;padding:6px 9px}
section{padding:0 12px}
nav button{font-size:18px;flex-direction:column;gap:4px;padding:13px 0}
.intro{flex-wrap:wrap;gap:9px;padding:14px 0}
.intro .art{width:72px}
.summary p{font-size:13px}
.track{width:100%;margin-top:8px}
.intro button{width:100%}
h2{font-size:19px}
.grid{grid-template-columns:repeat(5,1fr);gap:7px}
.level{height:53px;gap:0;border-radius:9px}
.level strong{font-size:19px}
footer{font-size:12px;padding:16px 0}
}
</style>
