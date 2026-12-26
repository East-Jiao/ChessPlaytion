<script setup>
// 固定种子的分形山脊。所有路径只在组件挂载时生成一次。
let seed = 318
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
function ridge(heights, rough) {
  const points = []
  function segment(x, y, end, h, scale) {
    if (end-x < 3) { points.push([Math.round(x),Math.round(y)]); return }
    const mid = (x+end)/2
    const elevation = (y+h)/2 + (rand()-.5)*scale
    segment(x,y,mid,elevation,scale*.63)
    segment(mid,elevation,end,h,scale*.63)
  }
  const dx=1600/(heights.length-1)
  heights.slice(1).forEach((h,i)=>segment(i*dx,heights[i],(i+1)*dx,h,rough))
  return 'M'+points.join(' ')+'L1600 '+heights.at(-1)+'V450H0Z'
}
const layers = [
  ridge([90,42,92,70,149,119,188,201,213,173,187,92,135,31,112,75,100],70),
  ridge([44,96,138,118,168,197,221,212,234,229,190,165,133,109,49,108,70],62),
  ridge([138,110,156,207,196,225,254,300,313,276,239,223,177,195,148,129,119],53),
  ridge([117,171,182,211,259,310,375,397,391,345,291,249,229,177,181,152,116],37)
]
const pines=Array.from({length:56},(_,i)=>{
  const x=i<26?rand()*308:1270+rand()*330
  const y=i<26?141+x*.29:185-(x-1270)*.14
  return 'translate('+x+' '+(y+rand()*24)+') scale('+(0.18+rand()*.6)+')'
})
</script>

<template>
<svg class="land" viewBox="0 0 1600 450" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <linearGradient id="wash" x2="0" y2="1">
      <stop stop-color="#2e5753"/><stop offset=".55" stop-color="#91a69a"/><stop offset="1" stop-color="#edeadd" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="mist" x2="0" y2="1">
      <stop stop-color="#fffdfa" stop-opacity="0"/><stop offset=".6" stop-color="#fffdf3" stop-opacity=".78"/><stop offset="1" stop-color="#fffdf3" stop-opacity="0"/>
    </linearGradient>
    <g id="pine" fill="#23443e">
      <path d="M0 0 -1-43 -10-41 -4-48 -8-47 0-63 7-50 4-50 11-42 2-43 2-33 9-43 15-35 9-36 18-29 3-31 1-23 -12-25 -9-31 -19-28 -12-38 -4-36 -9-35 -1-31 3 0Z"/>
      <path d="M1-22 -8-30 M1-14 12-27" stroke="#23443e" stroke-width="2"/>
    </g>
    <g id="roof" fill="#193732"><path d="M-54 0 Q-19-4-3-24 L0-34 3-24 Q25-4 54 0 L60-5 54 4 34 8H-34L-54 4-60-5Z"/>
      <path d="M-47 1Q-12-1 0-23Q14 0 47 1M-22 2L0-22 22 2" fill="none" stroke="#f3ebd3" opacity=".55"/></g>
  </defs>
  <circle class="sun" cx="475" cy="104" r="50" fill="#d86d49" opacity=".83"/>
  <path v-for="(d,i) in layers" :key="i" :d="d" fill="url(#wash)" :opacity="[.22,.36,.56,.87][i]"/>
  <g stroke="#213932" stroke-width="2.4" fill="none" class="birds">
    <path v-for="(p,i) in [[518,101,1],[563,89,.7],[549,128,.6],[605,100,.5],[580,118,.4]]" :key="i"
      :transform="'translate('+p[0]+' '+p[1]+') scale('+p[2]+')'" d="M-12-4Q-3-4 0 3 Q4-7 13-8"/>
  </g>
  <g opacity=".68"><use v-for="p in pines" :key="p" href="#pine" :transform="p"/></g>
  <g transform="translate(1231 185) scale(.94)" fill="#213d35">
    <path d="M-122 33 -90 14 -51 15 -33 0 56 1 69 12 130 5 190 50Z"/>
    <path d="M-34-3V-48H34V-3H29V-42H14V-3H10V-42H-10V-3H-14V-42H-29V-3ZM-42-5H42V1H-42ZM-39-11H39V-9H-39ZM-26-47V-75H26V-47H21V-72H10V-47H-10V-72H-21V-47Z"/>
    <use href="#roof" transform="translate(0 -47)"/>
    <use href="#roof" transform="translate(0 -77) scale(.82)"/>
    <path d="M0-103V-117" stroke="#193732" stroke-width="3"/>
    <circle cy="-115" r="3"/>
    <use href="#pine" transform="translate(-64 21) scale(.95)"/><use href="#pine" transform="translate(63 12) scale(1.3)"/>
  </g>
  <path d="M0 192 Q390 223 619 193T1100 198T1600 170V350H0Z" fill="url(#mist)"/>
</svg>
</template>
<style scoped>
.land{position:absolute;top:0;left:0;width:100%;height:clamp(330px,30vw,520px);pointer-events:none;z-index:-1}
.birds{animation:glide 15s ease-in-out infinite alternate}
@keyframes glide{to{transform:translate(54px,-14px)}}
@media(max-width:760px){.sun{transform-origin:475px 104px;transform:scaleY(.7)}.land{height:240px;width:146%;left:-23%}}
</style>
