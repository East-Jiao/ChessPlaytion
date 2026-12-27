<script setup>
import { computed, ref, watch } from 'vue'
import { session, ui, game, engine, isMyTurn, undoLocal, sendAction, rematch, requestHint, startPuzzle, showLevels } from '../state/store.js'

import { packs } from '../puzzles/index.js'
import { cleared, progress } from '../state/progress.js'

const state = computed(()=>session.state)
const trial = computed(()=>session.mode==='puzzle')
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
const target = ref(null)
function promptAction(type) {
  target.value = {type,turn:state.value.turn}
  ask.value.showModal()
}
function confirmAction() {
  ask.value.close()
  if (target.value.type==='restart') rematch()
  else if (target.value.turn===state.value.turn) sendAction({resign:true})
}
</script>

<template>
  <aside class="side">
    <section v-if="trial" class="mission">
      <h2>{{isGo?'连续打吃':'连续将军'}} <small>已过 {{cleared[session.gameKey].length}} / 50</small></h2>
      <p v-if="state.over" class="success">{{progress.persistent?'本关已通过，进度已保存。':'本关已通过，进度仅本次有效。'}}</p>
      <p v-else-if="ui.feedback" class="error" role="status">{{ui.feedback}}</p>
      <p v-else-if="ui.hint" class="success" role="status">提示 · {{ui.hint.label}}</p>
      <p v-else>{{isGo?'每一手都要叫吃或提掉红圈标记的白棋。':'每一步都要将军，直到将死黑方。'}}</p>
    </section>
    <section v-else-if="isGo">
      <p><span>{{state.size}} 路 · 白贴 {{state.komi}} 目</span><span>提子 {{state.captures[1]}} / {{state.captures[2]}}</span></p>
      <template v-if="state.phase==='mark'">
        <b>{{engine().liveScore(state).text}}</b>
        <p>点击棋子标记或取消整块死子，双方依次确认。</p>
      </template>
    </section>
    <section v-if="!trial && paired && (state.captured[1].length||state.captured[2].length)">
      <template v-for="n in [1,2]" :key="n">
        <p v-if="state.captured[n].length"><span>{{game().players[n-1]}}吃子</span><b>{{state.captured[n].map(piece).join(' ')}}</b></p>
      </template>
    </section>
    <section class="log">
      <h2>对局记录 <small>{{state.moves.length}} 手</small></h2>
      <div ref="moves" class="moves">
        <div v-if="!rows.length" class="empty">{{trial?'走出第一步，试试你的解法':game().desc}}</div>
        <div v-for="(row,i) in rows" :key="i" class="row">
          <i>{{i+1}}</i><span v-for="(cell,j) in row" :key="j">{{cell}}</span>
        </div>
      </div>
    </section>
    <section v-if="trial" class="ops">
      <button v-if="!state.over" class="btn primary" :disabled="!isMyTurn()" @click="requestHint">提示</button>
      <button v-if="!state.over" class="btn" :disabled="!ui.lastLocalStates.length" @click="undoLocal">悔棋</button>
      <button v-if="state.over && session.index+1<packs[session.gameKey].length" class="btn primary" @click="startPuzzle(session.index+1)">下一关</button>
      <button v-else-if="state.over" class="btn primary" @click="showLevels">返回选关</button>
      <button class="btn" @click="rematch">重试</button>
    </section>
    <section v-else class="ops">
      <template v-if="isGo && state.phase==='mark'">
        <button class="btn primary" :disabled="!isMyTurn()" @click="sendAction({confirm:true})">{{state.confirmed?'同意结算':'确认数子'}}</button>
        <button class="btn" :disabled="!isMyTurn()" @click="sendAction({resume:true})">继续对弈</button>
      </template>
      <button v-if="isGo && state.phase==='play'" class="btn" :disabled="!isMyTurn()" @click="sendAction({pass:true})">停着</button>
      <button v-if="!state.over" class="btn" :disabled="!ui.lastLocalStates.length" @click="undoLocal">悔棋</button>
      <button class="btn" @click="state.over ? rematch() : promptAction('restart')">{{state.over?'再来一局':'重开'}}</button>
      <button v-if="!state.over" class="btn danger" :disabled="ui.aiThinking" @click="promptAction('resign')">认输</button>
    </section>
    <dialog ref="ask"><section>
      <h2 v-if="target?.type==='restart'">重新开局？</h2>
      <h2 v-else>确认认输？</h2>
      <button class="btn" @click="ask.close()">取消</button>
      <button class="btn primary" @click="confirmAction">确认</button>
    </section></dialog>
  </aside>
</template>

<style scoped>
.side{background:var(--panel);border-radius:16px;border:1px solid var(--line);padding:0 20px;width:318px;display:flex;flex-direction:column;box-shadow:0 8px 22px #4338210a}
.side>section{padding:18px 0}
.side>section+section{border-top:1px solid var(--line)}
p,h2{display:flex;justify-content:space-between;align-items:center;gap:6px}
p{margin:4px 0;font-size:14px;color:var(--ink-dim)}
p b{max-width:68%}
.mission p{margin:10px 0 0}
.error{color:var(--accent)}
.success{color:var(--jade);font-weight:700}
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
.side>.mission{order:-2}
.side>.ops:not(:has(.primary)){border:none}
.side>.log{border-top:1px solid var(--line)}
.moves{min-height:0;max-height:132px}
.empty{padding:10px}
}
</style>
