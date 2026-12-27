<script setup>
import { computed, ref } from 'vue'
import { isMuted, toggleMute } from '../sound.js'
import { app, session } from '../state/store.js'
import { GAMES } from '../games/registry.js'

const dialog = ref(null)
const muted = ref(isMuted())
const tips = {
  xiangqi: ['红先黑后，先点棋子，再点标出的落点。马走日、象走田，马腿和象眼都不能被挡。炮吃子要隔一个炮架。','将帅不能照面，也不能走完后仍被将军。将死或困毙对手获胜。'],
  chess: ['白先黑后。王车易位时，王和相应的车都不能移动过，王不能处于将军中，也不能途经或落在受攻击的格子。','兵双步后，对手可立即吃过路兵。兵到达底线可升变为后、车、象或马。','将死获胜。逼和、子力不足、三次重复或五十回合无吃子且无进兵，自动判和。'],
  go: ['黑先白后，点击交叉点落子。相连的棋子共用气，无气的敌子被提走。禁止自杀与全局同形。','双方连续停着后，点选整块死子，再点一次可取消。双方依次确认数子，修改标记后需重新确认，有分歧可继续下。','按活子与围住的空点合计，白贴 7.5 目。AI 接受玩家的死子标注。'],
  gomoku: ['黑先白后，轮流在空交叉点落子。横、竖或斜线连续五颗及以上同色棋子即胜。','15 路自由规则，无禁手。棋盘放满仍无胜者则和棋。'],
  flight: ['每队 4 架，点击中央骰子，掷出 6 可起飞至起点或移动一架飞机。掷 6 后再掷，连续第三个 6 跳过本次行动。','沿箭头前进。落在同色环道格跳 4 格，起点和临近跑道的最后一格除外。直达飞机图案可沿虚线飞跃 12 格再跳 4 格，跳进入口则只飞跃。','每次落地会撞回该格的所有敌机。己方可叠放，每次只走一架。专属跑道安全，超过终点按余数折返。最先让 4 架都精确抵达星标的队伍获胜。'],
}
const trial = computed(()=>app.view==='levels' || session.mode==='puzzle')
const guide = computed(()=>{
  const key = app.selected
  if (!trial.value) return tips[key]
  const objective = key==='go'
    ? '你执黑。红圈标出要提掉的白棋。每一手都要让这块白棋只剩一口气，或直接提掉它。'
    : '你执'+GAMES[key].players[0]+'。每步都要将军，在规定步数内将死黑方。'+(key==='chess'?'残局不设王车易位权。':'困毙不算将死。')
  return [objective,'只计算你走的步数，对手会自动应招。如果走法不能保证在限步内完成目标，可以在原位重试。',
    '点击「提示」查看下一步，点击「悔棋」退回到上一步。通过后可任选其他关卡反复练习。']
})
</script>

<template>
  <div class="tools">
    <button :aria-label="muted?'开启音效':'关闭音效'" :title="muted?'开启音效':'关闭音效'" @click="muted=toggleMute()">
      <svg viewBox="0 0 24 24"><path d="M3 9H7L12 5V19L7 15H3Z"/><path :d="muted?'M16 10L21 15M21 10L16 15':'M16 9Q19 12 16 15 M19 6Q25 12 19 18'"/></svg>
    </button>
    <button @click="dialog.showModal()"><svg viewBox="0 0 24 24"><path d="M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20"/></svg>玩法</button>
    <dialog ref="dialog" @click.self="dialog.close()">
      <section><h2>{{ GAMES[app.selected].name }}{{trial?'闯关':'玩法'}}</h2>
        <p v-for="tip in guide" :key="tip">{{tip}}</p>
        <button class="btn primary" @click="dialog.close()">知道了</button>
      </section>
    </dialog>
  </div>
</template>

<style scoped>
.tools{display:flex;align-items:center;gap:10px}
.tools>button{display:flex;align-items:center;gap:7px;background:#fffcf2cd;border:1px solid #c4c3af;border-radius:30px;height:40px;padding:0 16px;box-shadow:0 2px 4px #4e483608}
.tools>button:first-child{width:40px;padding:9px}
.tools>button:hover{background:white}
svg{width:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
</style>
