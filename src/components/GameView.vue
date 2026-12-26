<script setup>
import { computed, ref, onMounted, watch } from 'vue'
import { session, game, wsStatus, myPlayerLabel, ready, isMyTurn, rematch, leaveToLobby, ui } from '../state/store.js'
import { LEVELS } from '../games/ai.js'
import BoardXiangqi from './BoardXiangqi.vue'
import BoardChess from './BoardChess.vue'
import BoardGo from './BoardGo.vue'
import BoardFlight from './BoardFlight.vue'
import SidePanel from './SidePanel.vue'
import Tools from './Tools.vue'

const boards = { xiangqi:BoardXiangqi, chess:BoardChess, go:BoardGo, gomoku:BoardGo, flight:BoardFlight }
const online = computed(()=>session.mode==='online')
const state = computed(()=>session.state)
const reviewing = ref(false)
const leave = ref(null)
const modeLabel = computed(() => {
  if (session.mode === 'local') return '同屏对战'
  if (online.value) return '房间 '+ session.code + ' · ' + myPlayerLabel()
  return 'AI 对战 · ' + LEVELS.find(l => l.key === session.level)?.name
})
const status = computed(()=>{
  const s = state.value
  if (s.over) return game().players[s.winner-1] ? game().players[s.winner-1]+'获胜' : '和棋'
  if (online.value && wsStatus.value!=='on') return '正在重连…'
  if (!ready()) return '等待玩家 '+session.seats.filter(Boolean).length+'/'+session.seats.length
  if (ui.aiThinking) return 'AI 思考中…'
  const side = game().players[s.turn-1]
  if (s.phase==='mark') return side+'核对死子'
  const prefix = s.statusText ? s.statusText+' · ' : ''
  if (online.value && isMyTurn()) return prefix+'轮到你了'
  return prefix + side + (session.gameKey==='flight' ? (s.dice?'选飞机':'掷骰子') : '行棋')
})
watch(()=>session.state?.over,()=>{ reviewing.value=false })
onMounted(()=>{
  document.title = game().name+' · 棋阁'
  window.scrollTo(0,0)
})
function back(){
  if (!state.value.over && (online.value || state.value.moves.length)) leave.value.showModal()
  else leaveToLobby()
}
</script>

<template>
  <main class="gameview" :class="session.gameKey">
    <header>
      <button class="back" @click="back"><span>‹</span> 大厅</button>
      <h1>{{game().name}}</h1>
      <Tools/>
    </header>
    <div class="bar">
      <span>{{modeLabel}}</span>
      <b aria-live="polite" :class="{think:ui.aiThinking}">{{status}}</b>
    </div>
    <div class="layout">
      <section class="board-wrap">
        <component :is="boards[session.gameKey]" v-bind="['go','gomoku'].includes(session.gameKey)?{gameKey:session.gameKey}:{}"/>
        <Transition name="over">
          <div v-if="state.over && !reviewing" class="over-mask">
            <div class="result">
              <h2>{{status}}</h2>
              <p v-if="status!==state.resultText">{{state.resultText}}</p>
              <button class="btn" @click="reviewing=true">查看棋盘</button>
              <button class="btn primary" :disabled="!ready()||session.votes.includes(session.seat)" @click="rematch">
                {{online && session.votes.includes(session.seat)?'等待其他玩家':'再来一局'}}
              </button>
            </div>
          </div>
        </Transition>
      </section>
      <SidePanel/>
    </div>
    <dialog ref="leave"><section>
      <h2>返回大厅？</h2>
      <p>{{online?'离开会释放你的座位，其他玩家可以加入。':'本局进度将丢失。'}}</p>
      <button class="btn" @click="leave.close()">继续对弈</button>
      <button class="btn primary" @click="leaveToLobby()">返回大厅</button>
    </section></dialog>
  </main>
</template>

<style scoped>
.gameview{--board:min(71vh,calc(94vw - 340px),680px);width:calc(var(--board) + 340px);margin:auto;padding:22px 0 max(24px,env(safe-area-inset-bottom));animation:enter .4s}
.gameview.xiangqi,.gameview.flight{--board:min(68vh,calc(94vw - 340px),640px)}
header,.bar,.layout,.back{display:flex;align-items:center;justify-content:space-between}
header{position:relative;min-height:46px}
h1{font:700 29px var(--serif);letter-spacing:.09em;position:absolute;left:50%;transform:translateX(-50%)}
.back{gap:8px;background:var(--panel);padding:0 15px;border-radius:30px;border:1px solid #d6cebd;height:40px}
.back span{font:28px Georgia}
.bar{padding:14px 0;margin:10px 0 4px;border-top:1px solid #d7d1c2;color:var(--ink-dim)}
.bar b{color:var(--jade)}
.bar b:before{content:'';display:inline-block;width:9px;height:9px;background:var(--accent);border-radius:50%;margin-right:8px}
.think:before{animation:blink .56s alternate infinite}
@keyframes blink{to{opacity:.25}}
.layout{align-items:flex-start;gap:22px}
.board-wrap{position:relative}
.board-wrap :deep(.board-frame){border-radius:14px;overflow:hidden;box-shadow:0 12px 28px #614f3426,0 3px 0 #9d7b4b}
.over-mask{position:absolute;inset:0;display:grid;place-items:center;background:#172b234f;border-radius:14px}
.result{width:min(92%,348px);background:var(--panel);text-align:center;padding:24px 8px;border-radius:16px;box-shadow:0 18px 45px #172b2333;animation:enter .35s}
.result h2{font:700 28px var(--serif);color:var(--accent)}
.result p{margin-top:12px}
.result button{margin:18px 4px 0}
.over-enter-active,.over-leave-active{transition:opacity .25s}
.over-enter-from,.over-leave-to{opacity:0}
@media(max-width:820px){
.gameview,.gameview.xiangqi,.gameview.flight{--board:min(94vw,610px);width:var(--board);padding-top:10px}
.layout{flex-direction:column;gap:16px}
.bar{padding:10px 0;font-size:14px}
h1{font-size:21px}
.tools{transform:scale(.82);transform-origin:right}
.back{height:34px;padding:0 11px}
}
@media(max-width:385px){h1{font-size:18px;left:46%}.bar{font-size:12px}}
</style>
