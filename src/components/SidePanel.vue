<script setup>
import { computed, ref, watch } from 'vue'
import { session, ui, game, engine, myPlayerLabel, ready, canRematch, isMyTurn, undoLocal, sendAction, rematch, toast } from '../state/store.js'

const state = computed(()=>session.state)
const online = computed(()=>session.mode==='online')
const isGo = computed(()=>session.gameKey==='go')
const paired = computed(()=>['chess','xiangqi'].includes(session.gameKey))
const ask = ref(null)
const moves = ref(null)
const rows = computed(()=>{
  const list=state.value.moves
  const n=paired.value?2:1
  return Array.from({length:Math.ceil(list.length/n)},(_,i)=>list.slice(i*n,i*n+n))
})
watch(()=>state.value?.moves.length,()=>{
  if (moves.value) moves.value.scrollTop = moves.value.scrollHeight
},{flush:'post'})

function piece(p) {
  if (session.gameKey==='xiangqi') return engine().pieceChar(p)
  return {K:'王',Q:'后',B:'象',R:'车',N:'马',P:'兵'}[p[1]]
}
async function invite() {
  const url = new URL(location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('room',session.code)
  try {
    await navigator.clipboard.writeText(url.href)
    toast('邀请链接已复制')
  } catch { toast('请分享房间码 '+session.code) }
}
const voted = computed(()=>session.votes.includes(session.seat))
const target = ref(null)
function promptAction(type) {
  target.value = {type,turn:state.value.turn}
  ask.value.showModal()
}
function confirmAction() {
  ask.value.close()
  if (target.value.type==='restart') rematch()
  else if (online.value || target.value.turn===state.value.turn) sendAction({resign:true})
}
</script>

<template>
  <aside class="side">
    <section v-if="online" class="room">
      <div><b>房间 {{session.code}}</b><button @click="invite">复制邀请链接</button></div>
      <p v-for="(on,i) in session.seats" :key="i">
        <span>{{game().players[i]}} {{i+1===session.seat?'· 我':''}}</span>
        <span>{{!state.over && state.retired?.includes(i+1)?'已认输':on?'已就位':'等待加入'}}</span>
      </p>
    </section>
    <section v-if="isGo">
      <p><span>{{state.size}} 路 · 白贴 {{state.komi}} 目</span><span>提子 {{state.captures[1]}} / {{state.captures[2]}}</span></p>
      <template v-if="state.phase==='mark'">
        <b>{{engine().liveScore(state).text}}</b>
        <p>点击棋子标记或取消整块死子，双方依次确认。</p>
      </template>
    </section>
    <section v-if="paired && (state.captured[1].length||state.captured[2].length)">
      <template v-for="n in [1,2]" :key="n">
        <p v-if="state.captured[n].length"><span>{{game().players[n-1]}}吃子</span><b>{{state.captured[n].map(piece).join(' ')}}</b></p>
      </template>
    </section>
    <section class="log">
      <h2>对局记录 <small>{{state.moves.length}} 手</small></h2>
      <div ref="moves" class="moves">
        <div v-if="!rows.length" class="empty">{{game().desc}}</div>
        <div v-for="(row,i) in rows" :key="i" class="row">
          <i>{{i+1}}</i><span v-for="(cell,j) in row" :key="j">{{cell}}</span>
        </div>
      </div>
    </section>
    <section class="ops">
      <p v-if="session.votes.length">已有 {{session.votes.length}} / {{session.seats.length}} 人同意重开</p>
      <template v-if="isGo && state.phase==='mark'">
        <button class="btn primary" :disabled="!isMyTurn()" @click="sendAction({confirm:true})">{{state.confirmed?'同意结算':'确认数子'}}</button>
        <button class="btn" :disabled="!isMyTurn()" @click="sendAction({resume:true})">继续对弈</button>
      </template>
      <button v-if="isGo && state.phase==='play'" class="btn" :disabled="!isMyTurn()" @click="sendAction({pass:true})">停着</button>
      <button v-if="!online && !state.over" class="btn" :disabled="!ui.lastLocalStates.length" @click="undoLocal">悔棋</button>
      <button class="btn" :disabled="!canRematch()||voted" @click="online || state.over ? rematch() : promptAction('restart')">
        {{state.over?'再来一局':online?'投票重开':'重开'}}
      </button>
      <button v-if="!state.over && !state.retired?.includes(session.seat)" class="btn danger" :disabled="!ready()||ui.aiThinking" @click="promptAction('resign')">认输</button>
    </section>
    <dialog ref="ask"><section>
      <h2 v-if="target?.type==='restart'">重新开局？</h2>
      <h2 v-else>{{session.mode==='local'?game().players[target?.turn-1]:myPlayerLabel()}}确认认输？</h2>
      <button class="btn" @click="ask.close()">取消</button>
      <button class="btn primary" @click="confirmAction">确认</button>
    </section></dialog>
  </aside>
</template>

<style scoped>
.side{background:var(--panel);border-radius:16px;border:1px solid var(--line);padding:0 20px;width:318px;display:flex;flex-direction:column;box-shadow:0 8px 22px #4338210a}
.side>section{padding:18px 0}
.side>section+section{border-top:1px solid var(--line)}
p,.room div,h2{display:flex;justify-content:space-between;align-items:center;gap:6px}
p{margin:4px 0;font-size:14px;color:var(--ink-dim)}
p b{max-width:68%}
.room button,.room b{color:var(--accent)}
.room div{margin-bottom:12px}
h2{font:700 21px var(--serif)}
small{font:14px system-ui;color:var(--ink-dim)}
.moves{margin-top:12px;overflow:auto;max-height:min(35vh,320px);min-height:130px}
.row{display:flex;padding:8px 6px;font-size:14px}
.row:nth-child(odd){background:#f7f4eb}
.row:last-child{font-weight:bold;color:var(--accent)}
.row i{width:32px;font-style:normal;color:#7b796d;font-size:13px}
.row span{flex:1}
.empty{color:var(--ink-dim);text-align:center;padding-top:44px}
.ops{display:flex;flex-wrap:wrap;gap:8px}
.ops p{width:100%}
.ops button{flex:1 0 auto}
@media(max-width:820px){
.side{width:100%;padding:0 14px}
.side>section{padding:12px 0}
.ops{order:-1}
.side>.ops{border:none}
.side>.log{border-top:1px solid var(--line)}
.moves{min-height:0;max-height:132px}
.empty{padding:10px}
}
</style>
