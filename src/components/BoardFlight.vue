<script setup>
import { computed, ref, watch } from 'vue'
import { session, isMyTurn, sendAction } from '../state/store.js'
import { FINISH, NAMES, quadrant, ring, legalPlanes, route } from '../games/flight/engine.js'

const state = computed(() => session.state)
const colors = ['#cf4d38', '#3278b5', '#238362', '#c58a1c']
const stops = Array.from({length:52}, (_,i) => {
  const a = Math.PI * ((i+2)/26 - 1)
  return [320 + Math.cos(a)*262, 320 + Math.sin(a)*262]
})
const tileColor = i => {
  const seat = colors.findIndex((_,n) => quadrant(state.value,n+1) === i%4 && n < state.value.count)
  return colors[seat] || '#a8b5b4'
}
const hangars = [[73,72],[567,72],[567,568],[73,568]]
function coords(seat, i, p) {
  const s = state.value
  const q = quadrant(s,seat)
  if (p === -1) return [hangars[q][0]+(i%2?21:-21),hangars[q][1]+(i>1?27:-15)]
  if (p<=50) return stops[ring(s,seat,p)]
  const d = 262-(p-50)*34
  return [[320-d,320],[320,320-d],[320+d,320],[320,320+d]][q]
}
const legal = computed(()=>legalPlanes(state.value))
const pieces = computed(()=>state.value.planes.flatMap((row,n)=>row.map((p,i)=>{
  const [x,y] = coords(n+1,i,p)
  const stack = p<0?[]:row.flatMap((a,j)=>a===p?[j]:[])
  return {x,y,i,seat:n+1,active:n+1===state.value.turn && legal.value.includes(i),
    count:stack.length,hidden:stack.length && stack[0]!==i}
})).filter(p=>!p.hidden))
const hint = p => route(p,state.value.dice).at(-1)
// 逐格沿环道飞行，再经过跳格和飞跃的每个落点。
const board = ref(null)
watch(()=>state.value?.lastMove, m=>{
  if (!m || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const piece = board.value?.querySelector('[data-id="'+m.turn+'-'+m.plane+'"]')
  if (!piece?.animate) return
  const steps = [m.from]
  if (m.from>=0) {
    for(let p=m.from+1;p<=m.from+state.value.lastRoll;p++) steps.push(FINISH-Math.abs(FINISH-p))
  } else steps.push(0)
  steps.push(...m.path.slice(1))
  piece.animate(steps.map(step=>{
    const [x,y]=coords(m.turn,m.plane,step)
    return {transform:'translate('+x+'px,'+y+'px)'}
  }),{duration:Math.min(585,220+steps.length*48),easing:'ease-in-out'})
},{flush:'post'})
const dots = [[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]]
</script>

<template>
  <div class="flight board-frame">
    <svg ref="board" viewBox="0 0 640 640" aria-label="飞行棋棋盘">
      <defs>
        <pattern id="sky" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" fill="#587981" opacity=".17"/>
        </pattern>
        <path id="aircraft" d="M0-16 Q4-16 4-6 L15 1 V5 L4 3 L3 10 L7 13 V15 L0 14 L-7 15 V13 L-3 10 L-4 3 L-15 5 V1 L-4-6 Q-4-16 0-16Z"/>
      </defs>
      <rect width="640" height="640" fill="url(#sky)"/>
      <circle cx="320" cy="320" r="262" fill="#fffaf0" stroke="#d3dcd9" stroke-width="38"/>
      <circle cx="320" cy="320" r="217" fill="none" stroke="#ddd6c4" stroke-dasharray="2 6" stroke-width="3"/>
      <g v-for="([x,y],i) in stops" :key="i" :transform="'translate('+x+' '+y+')'" :fill="tileColor(i)">
        <circle r="14.8"/>
        <path d="M-4-6 4 0-4 6" stroke="white" stroke-width="2.5" fill="none" :transform="'rotate('+((i+2)*360/52-90)+')'"/>
      </g>
      <g v-for="seat in state.count" :key="seat" :color="colors[seat-1]">
        <g :transform="'translate('+hangars[quadrant(state,seat)]+')'">
          <rect x="-59" y="-57" width="118" height="116" rx="30" fill="white" stroke="currentColor" :stroke-width="state.turn===seat?6:2"/>
          <text y="-34" font-size="17" text-anchor="middle" font-weight="bold" fill="currentColor">{{ NAMES[seat-1] }} · {{ state.retired.includes(seat)?'退出':state.planes[seat-1].filter(p=>p===FINISH).length+'/4' }}</text>
        </g>
        <g :transform="'rotate('+quadrant(state,seat)*90+' 320 320)'" fill="currentColor">
          <rect x="74" y="302" width="209" height="36" rx="18" opacity=".16"/>
          <g v-for="n in 6" :key="n" :transform="'translate('+(58+34*n)+' 320)'">
            <circle r="14" fill="white" stroke="currentColor" stroke-width="2"/>
            <path v-if="n<6" d="M-4-6 4 0-4 6Z"/>
            <path v-else d="M0-11 3-3 11-3 5 2 7 10 0 6-7 10-5 2-11-3-3-3Z"/>
          </g>
          <path :d="'M'+stops[20]+' Q470 335 '+stops[32]" stroke="currentColor" stroke-width="2" fill="none" stroke-dasharray="6 6" opacity=".55"/>
          <circle :cx="stops[20][0]" :cy="stops[20][1]" r="13" fill="currentColor"/>
          <use href="#aircraft" :transform="'translate('+stops[20]+') rotate(180) scale(.68)'" fill="white"/>
        </g>
      </g>
      <g v-for="p in pieces" :key="p.seat+'-'+p.i" :data-id="p.seat+'-'+p.i" class="jet" :class="{ready:p.active&&isMyTurn()}"
        :style="{transform:'translate('+p.x+'px,'+p.y+'px)', color:colors[p.seat-1]}"
        @click="p.active&&isMyTurn()&&sendAction({plane:p.i})">
        <circle v-if="p.active" r="20" fill="none" stroke="currentColor" stroke-width="3"/>
        <circle r="16" fill="white" stroke="currentColor" stroke-width="2"/>
        <use href="#aircraft" fill="currentColor" transform="rotate(38) scale(.85)"/>
        <circle cx="12" cy="12" r="9" fill="#283f47"/>
        <text x="12" y="17" fill="white" text-anchor="middle" font-weight="bold" font-size="14">{{ p.count>1?'×'+p.count:p.i+1 }}</text>
      </g>
    </svg>
    <button class="roll" :style="{background:colors[state.turn-1]}" :disabled="!isMyTurn()||!!state.dice||state.over" @click="sendAction({roll:true})">
      <span class="dice" :key="state.moves.length+'-'+state.dice"><i v-for="n in 9" :key="n" :class="{dot:dots[state.lastRoll||6].includes(n-1)}"/></span>
      {{ state.dice?'选飞机':'掷骰子' }}
    </button>
    <div class="controls">
      <b v-if="state.dice||!state.moves.length" :style="{color:colors[state.turn-1]}">{{ NAMES[state.turn-1] }}</b>
      <template v-if="state.dice">
        <button v-for="i in legal" :key="i" :disabled="!isMyTurn()" @click="sendAction({plane:i})">{{i+1}}号 · {{state.planes[state.turn-1][i]<0?'起飞':hint(state.planes[state.turn-1][i])===56?'到达':hint(state.planes[state.turn-1][i])}}</button>
      </template>
      <span v-else>{{state.moves.at(-1)||'掷出 6 点即可起飞'}}</span>
    </div>
  </div>
</template>

<style scoped>
.flight{width:var(--board);background:#edf3ee;border-radius:18px;box-shadow:0 14px 36px #283d3929;container-type:inline-size}
svg{display:block;width:100%}
.jet{transition:transform .42s cubic-bezier(.2,.9,.35,1);filter:drop-shadow(0 3px 2px #3348)}
.ready{cursor:pointer}
.ready circle:first-child{animation:pulse 1s infinite alternate}
@keyframes pulse{to{stroke-width:6;opacity:.6}}
.roll{position:absolute;left:43%;top:43cqw;width:14%;aspect-ratio:1;border:none;border-radius:50%;display:grid;place-content:center;gap:3px;color:white;font-weight:bold;font-size:2.6cqw;box-shadow:0 4px 0 #2234}
.dice{background:white;width:6cqw;aspect-ratio:1;border-radius:20%;display:grid;grid-template-columns:repeat(3,1fr);gap:8%;padding:12%;margin:auto;animation:roll .34s ease-out}
.dot{border-radius:50%;background:#243c41}
@keyframes roll{from{transform:rotate(-160deg) scale(.7)}}
.controls{border-top:1px solid #cfdbd6;display:flex;align-items:center;justify-content:center;gap:1cqw;min-height:50px;font-size:clamp(12px,3cqw,15px);color:#233632}
.controls button{color:#173931;border:1px solid #cfdbd6;background:white;border-radius:7px;font-size:inherit;padding:10px 1.2cqw}
</style>
