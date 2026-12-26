<script setup>
defineProps({kind:String})
</script>

<template>
<svg viewBox="0 0 200 156" aria-hidden="true" class="art">
  <defs v-if="kind==='xiangqi'">
    <linearGradient id="edge"><stop stop-color="#70381f"/><stop offset=".3" stop-color="#c48142"/><stop offset=".65" stop-color="#ae642f"/><stop offset="1" stop-color="#62331e"/></linearGradient>
    <radialGradient id="wood" cx=".38" cy=".18" r=".85"><stop stop-color="#fff3cb"/><stop offset=".72" stop-color="#eac184"/><stop offset=".96" stop-color="#c78947"/><stop offset="1" stop-color="#fff2c1"/></radialGradient>
    <g id="disc">
      <ellipse cy="12" rx="54" ry="50" fill="url(#edge)"/>
      <path d="M-54 0V12H54V0" fill="url(#edge)"/>
      <ellipse rx="54" ry="50" fill="url(#wood)" stroke="#9f5d28" stroke-width="1.5"/>
      <ellipse rx="45" ry="42" fill="none" stroke="#fff2cb" stroke-width="5"/>
      <ellipse cy="-1" rx="45" ry="42" fill="none" stroke="currentColor" stroke-width="3"/>
      <ellipse cy="-1" rx="40" ry="37" fill="none" stroke="currentColor"/>
    </g>
  </defs>
  <defs v-if="kind==='chess'">
    <linearGradient id="onyx"><stop stop-color="#121e21"/><stop offset=".22" stop-color="#647274"/><stop offset=".34" stop-color="#364548"/><stop offset=".68" stop-color="#0c161a"/><stop offset=".94" stop-color="#233133"/><stop offset="1" stop-color="#677575"/></linearGradient>
    <linearGradient id="ivory"><stop stop-color="#bca98b"/><stop offset=".25" stop-color="#fffdf2"/><stop offset=".46" stop-color="#f9f0d8"/><stop offset=".82" stop-color="#b8a889"/><stop offset="1" stop-color="#f6e7c3"/></linearGradient>
    <path id="base" d="M-26-19Q-38-16-36-9L-40-4V3Q-1 13 40 3V-4L36-9Q38-16 26-19Z"/>
  </defs>
  <defs v-if="kind==='go'||kind==='gomoku'">
    <radialGradient :id="kind+'b'" cx=".32" cy=".21" r=".75"><stop stop-color="#677073"/><stop offset=".5" stop-color="#273035"/><stop offset=".93" stop-color="#0b1114"/><stop offset="1" stop-color="#333839"/></radialGradient>
    <radialGradient :id="kind+'w'" cx=".3" cy=".2" r=".8"><stop stop-color="#fffffe"/><stop offset=".48" stop-color="#f8f6ee"/><stop offset=".89" stop-color="#d6d0c5"/><stop offset="1" stop-color="#aaa69c"/></radialGradient>
  </defs>
  <circle cx="100" cy="77" r="65" fill="currentColor" opacity=".14"/>
  <circle cx="100" cy="77" r="70" fill="none" stroke="currentColor" stroke-dasharray="1 5" opacity=".45"/>
  <g v-if="kind==='xiangqi'" class="shade" font-family="KaiTi,STKaiti,serif" font-size="60" font-weight="bold" text-anchor="middle">
    <g transform="translate(70 70) rotate(-16) scale(.88)" color="#303431"><use href="#disc"/><text fill="currentColor" y="18">將</text></g>
    <g transform="translate(123 84) rotate(12)" color="#ae3020"><use href="#disc"/><text fill="currentColor" y="19">帥</text></g>
  </g>
  <g v-else-if="kind==='chess'" class="shade">
    <g transform="translate(135 116) scale(.74)" fill="url(#ivory)" stroke="#a6987e">
      <path d="M-4-136H4V-128H13V-120H4V-107H-4V-120H-13V-128H-4Z"/>
      <path d="M-17-72 L-29-102 Q0-118 29-102 L17-72 Q9-40 29-17 L-29-17 Q-10-40-17-72"/>
      <rect x="-22" y="-76" width="44" height="8" rx="4"/><use href="#base"/>
    </g>
    <g transform="translate(84 133)" fill="url(#onyx)" stroke="#152327" stroke-linejoin="round">
      <path d="M-27-16C-28-46 12-48-7-84L-24-62L-41-58L-48-67L-35-94L-27-107L-26-126L-15-116L-5-124L-4-114Q20-111 31-82Q42-52 28-16Z"/>
      <path d="M3-112Q35-108 39-66L32-70L39-57L33-59L37-47L30-49L33-36L24-33Q46-89 3-112" fill="#19272a"/>
      <path d="M-42-65L-28-73L-14-90L-3-94Q14-79 3-62Q1-57-7-50M-13-107Q13-106 23-72" stroke="#a1aeab" fill="none" stroke-width="2" opacity=".7"/>
      <path d="M-31-93L-19-98L-23-92Z" fill="#edc280"/><circle cx="-40" cy="-69" r="2" fill="#151d1d"/>
      <use href="#base"/><path d="M-36-9Q0-4 36-9" stroke="#8f9b93" fill="none"/>
    </g>
  </g>
  <g v-else-if="kind==='go'" class="shade">
    <g transform="translate(26 61) skewY(-8)" fill="#885328" stroke="#693c1c">
      <path d="M0 0Q-6 77 42 76Q89 75 84 0" fill="#996335"/>
      <path d="M3 32Q40 54 81 32M10 49Q39 68 74 49M0 12Q44 36 84 12" fill="none" stroke="#dba569" stroke-width="3"/>
      <ellipse rx="43" ry="19" cx="42" fill="#452b18" stroke="#bd8246" stroke-width="5"/>
      <ellipse v-for="([x,y],i) in [[23,-7],[42,-10],[61,-7],[36,-4],[15,1],[51,4],[31,6],[67,0],[44,0]]" :key="i" :cx="x" :cy="y" rx="11" ry="7" stroke="none" fill="url(#gow)"/>
    </g>
    <ellipse cx="129" cy="89" rx="43" ry="36" fill="url(#gob)" transform="rotate(18 129 89)"/>
    <ellipse cx="94" cy="118" rx="36" ry="24" fill="url(#gow)" transform="rotate(-6 94 118)"/>
  </g>
  <g v-else-if="kind==='gomoku'" transform="translate(99 80) rotate(-13) skewX(8) scale(1 .83)" class="shade">
    <rect x="-68" y="-68" width="136" height="143" rx="6" fill="#91602e"/>
    <rect x="-68" y="-68" width="136" height="136" rx="5" fill="#e9bb74"/>
    <path v-for="n in 5" :key="n" :d="'M-54 '+(n*27-81)+'h108 M'+(n*27-81)+'-54v108'" stroke="#946337" stroke-width="1.6"/>
    <circle v-for="([x,y],i) in [[-54,54],[-27,27],[0,0],[27,-27],[54,-54],[-27,0],[-27,-27],[27,0],[0,27]]" :key="i" :cx="x" :cy="y-2" r="13.4" :fill="i<5?'url(#gomokub)':'url(#gomokuw)'" style="filter:drop-shadow(0 3px 1px #38221099)"/>
  </g>
  <g v-else>
    <path d="M22 116Q-4 90 36 76C85 58 44 119 18 109Q-4 99 94 76" fill="none" stroke="#ae5137" stroke-width="2" stroke-dasharray="5 5"/>
    <g transform="translate(108 68) rotate(46)" class="shade" stroke-linejoin="round">
      <path d="M-6-24L-65 9V22L-6 12M6-24L65 9V22L6 12M-5 40L-26 53V61L0 55L26 61V53L5 40" fill="#d24b31" stroke="#963c27" stroke-width="2"/>
      <path d="M-55 4V21M55 4V21" stroke="#ffe2ac" stroke-width="5"/>
      <path d="M0-78C18-78 14-11 4 54Q0 68-4 54C-14-11-18-78 0-78" fill="#fff4db" stroke="#d4b788" stroke-width="2"/>
      <path d="M0-78Q10-77 11-53H-11Q-10-77 0-78M0 19L4 56L0 65L-4 56Z" fill="#dc472c"/>
      <path d="M-9-41Q0-48 9-41L8-34Q0-39-8-34" fill="#254856"/>
      <path d="M0-29V12" stroke="#d6b890" stroke-dasharray="2 4" stroke-width="4"/>
    </g>
    <g class="shade" transform="translate(148 118) rotate(-15)">
      <rect x="-19" y="-15" width="40" height="40" rx="8" fill="#ceaf88"/><rect x="-19" y="-19" width="40" height="39" rx="8" fill="#fffbec"/>
      <circle v-for="i in 6" :key="i" :cx="i%2?9:-7" :cy="Math.floor((i-1)/2)*10-10" r="3.3" fill="#b9462c"/>
    </g>
  </g>
</svg>
</template>

<style scoped>
.art{display:block;width:100%;overflow:visible;transition:transform .45s cubic-bezier(.22,.8,.27,1.3)}
.shade{filter:drop-shadow(2px 7px 4px #32291b40)}
</style>
