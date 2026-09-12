// 斗兽棋 AI：多重卷积评估（兵力/距离兽穴/危险三平面 → 两层 3×3 卷积 → 全局池化）+ α-β 搜索。
// 四档：简单（一步 + 大噪声）/ 普通（两步）/ 困难（三层 + topK 剪枝）/ 无法战胜（六层深算）。
import * as engine from './engine.js'
import { convLayer, poolGlobal } from '../cnn.js'
import { alphaBeta, levelConf } from '../search.js'

const W = engine.W, H = engine.H

// 卷积核（两层，均检测 3×3 邻域内兵力与地形的组合模式）
const L1 = [
  // 己方兵力聚集
  { kh: 3, kw: 3, c: [[1, 1, 1, 1, 2, 1, 1, 1, 1]], bias: -0.3 },
  // 敌方兵力聚集
  { kh: 3, kw: 3, c: [null, [1, 1, 1, 1, 2, 1, 1, 1, 1]], bias: -0.3 },
  // 己方推进（叠加在兽穴梯度上）
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 3, 1, 1, 1, 1]], bias: 0 },
  // 周边危险（敌强我弱的局部对比）
  { kh: 3, kw: 3, c: [[-1, -1, -1, -1, 4, -1, -1, -1, -1], [1, 1, 1, 1, -2, 1, 1, 1, 1]], bias: 0 },
]
const L2 = [
  { kh: 3, kw: 3, c: [[1, 1, 1, 1, 1, 1, 1, 1, 1]], bias: 0 },
  { kh: 3, kw: 3, c: [null, [1, 1, 1, 1, 1, 1, 1, 1, 1]], bias: 0 },
  { kh: 3, kw: 3, c: [null, null, [1, 1, 1, 1, 1, 1, 1, 1, 1]], bias: 0 },
  { kh: 3, kw: 3, c: [null, null, null, [1, 1, 1, 1, 1, 1, 1, 1, 1]], bias: 0 },
]
const HEAD = [1.2, 0.5, -1.2, -0.5, 1.5, 0.6, -1.5, -0.6, 0.9, 0.4, -2.0, -1.0]

const RANK_VAL = { 8: 340, 7: 300, 6: 290, 5: 200, 4: 170, 3: 160, 2: 120, 1: 260 } // 鼠克象 → 价值上调

function denDist(i, player) {
  const den = engine.DENS[player === 1 ? 2 : 1] // 敌方兽穴
  const x = i % W, y = (i / W) | 0
  const dx = den % W, dy = (den / W) | 0
  return Math.abs(x - dx) + Math.abs(y - dy)
}

function planesOf(state, player) {
  const { board } = state
  const pMine = new Float32Array(W * H)
  const pFoe = new Float32Array(W * H)
  const pAdv = new Float32Array(W * H)
  const pDanger = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const p = board[i]
    if (p) {
      const mine = (p[0] === 'b' ? 1 : 2) === player
      const strength = (+p[1]) / 8
      if (mine) pMine[i] = strength
      else pFoe[i] = strength
    }
    pAdv[i] = 1 - denDist(i, player) / 14
    // 危险格：落点会被更强的敌兽 immediate 吃掉
    let danger = 0
    const x = i % W, y = (i / W) | 0
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue
      const q = board[ny * W + nx]
      if (q && (q[0] === 'b' ? 1 : 2) !== player) danger = Math.max(danger, (+q[1]) / 8)
    }
    pDanger[i] = danger
  }
  return [pMine, pFoe, pAdv, pDanger]
}

function evaluate(state) {
  const me = state.turn
  const foe = me === 1 ? 2 : 1
  let mat = 0
  for (const p of state.board) {
    if (!p) continue
    const mine = (p[0] === 'b' ? 1 : 2) === me
    mat += (mine ? 1 : -1) * RANK_VAL[+p[1]]
  }
  // 推进分：离敌方兽穴越近越好（用最小距离）
  let adv = 0, foeAdv = 0
  for (let i = 0; i < W * H; i++) {
    const p = state.board[i]
    if (!p) continue
    const mine = (p[0] === 'b' ? 1 : 2) === me
    const d = denDist(i, mine ? me : foe)
    const closeness = (14 - d) / 14
    if (mine) adv = Math.max(adv, closeness * 120)
    else foeAdv = Math.max(foeAdv, closeness * 120)
  }
  // 兽穴紧迫感：敌兽逼近我穴（1 格 = 下一手可进穴）
  let denThreat = 0
  const myDen = engine.DENS[me], foeDen = engine.DENS[foe]
  for (let i = 0; i < W * H; i++) {
    const p = state.board[i]
    if (!p) continue
    const mine = (p[0] === 'b' ? 1 : 2) === me
    const dMy = hexDist(i, myDen), dFoe = hexDist(i, foeDen)
    if (!mine) {
      if (dMy === 1) denThreat -= 700
      else if (dMy === 2) denThreat -= 140
    } else {
      if (dFoe === 1) denThreat += 480
      else if (dFoe === 2) denThreat += 90
    }
  }
  // 威胁检测：站在「会被更强敌兽吃到」格子上的棋子 → 按价值折损
  //（行棋方有先手应对权，自身威胁折半；对方威胁全额）
  const threatToMe = threatened(state, me)
  const threatToFoe = threatened(state, foe)
  const cnn = cnnEval(state, me)
  return mat + adv - foeAdv + denThreat - threatToFoe + threatToMe * 0.5 + cnn * 6 // cnn 仅微调阵型，战术项主导
}

function hexDist(a, b) {
  return Math.abs((a % W) - (b % W)) + Math.abs(((a / W) | 0) - ((b / W) | 0))
}

/** player 方所有棋子当前被敌兽威胁的总价值折损 */
function threatened(state, player) {
  const foe = player === 1 ? 2 : 1
  let sum = 0
  for (let i = 0; i < W * H; i++) {
    const p = state.board[i]
    if (!p || (p[0] === 'b' ? 1 : 2) !== player) continue
    const x = i % W, y = (i / W) | 0
    const pInFoeTrap = engine.trapOwner(i) === foe
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue
      const j = ny * W + nx
      const q = state.board[j]
      if (!q || (q[0] === 'b' ? 1 : 2) !== foe) continue
      if (engine.isRiver(i) !== engine.isRiver(j)) continue // 水陆不互吃
      if (pInFoeTrap) { sum += RANK_VAL[+p[1]] * 0.5; break } // 我兽困在敌方陷阱，任何敌兽可吃
      const qrEff = engine.trapOwner(j) === player ? 0 : +q[1] // 敌兽在我方陷阱 → 战力 0
      const pr = +p[1]
      const canEat = qrEff === 0 ? false
        : (qrEff === 1 && pr === 8) ? true   // 鼠吃象（岸上，已由水陆过滤保证）
        : (qrEff === 8 && pr === 1) ? false  // 象不能吃鼠
        : qrEff >= pr
      if (canEat) { sum += RANK_VAL[pr] * 0.5; break }
    }
  }
  return sum
}

function cnnEval(state, viewer) {
  const planes = planesOf(state, viewer)
  const l1 = convLayer(planes, W, H, L1)
  const l2 = convLayer(l1, W, H, L2)
  const feats = poolGlobal(l2, W, H)
  let s = 0
  for (let i = 0; i < HEAD.length; i++) s += HEAD[i] * (feats[i] ?? 0)
  return s
}

export function pickMove(state, level = 'normal') {
  if (state.over) return null
  const me = state.turn
  const conf = levelConf(level, {
    easy: { depth: 1, noise: 130, timeMs: 80 },
    normal: { depth: 2, noise: 20, timeMs: 250 },
    hard: { depth: 3, noise: 0, topK: 14, timeMs: 700 },
    master: { depth: 5, noise: 0, topK: 18, timeMs: 1300 },
  }[level] || {})

  if (level === 'easy') {
    // 入门：只做一步评估（吃子/推进），大幅随机
    const moves = engine.allLegalMoves(state, me)
    if (!moves.length) return null
    const scored = moves.map(m => {
      const r = engine.applyAction(state, m)
      let v = 0
      if (r.state.over) v = r.state.winner === me ? 1e6 : r.state.winner === 0 ? 0 : -1e6
      else {
        const p = state.board[m.from]
        if (m.to && state.board[m.to]) v += RANK_VAL[+state.board[m.to][1]] / 2
        v += (14 - denDist(m.to, foeOf(me))) * 4
        if (+p[1] === 1 && state.board[m.to]) v += 30
      }
      return { m, v: v + Math.random() * 90 }
    })
    scored.sort((a, b) => b.v - a.v)
    return { from: scored[0].m.from, to: scored[0].m.to }
  }

  const r = alphaBeta({
    state,
    genMoves: s => engine.allLegalMoves(s, s.turn),
    apply: (s, m) => engine.applyAction(s, m),
    evaluate,
    isOver: s => s.over,
    winnerOf: s => s.winner,
    // 困难/无法战胜：静态吃子延伸（按猎物价值排序），避免吃子战术误判
    capturesOf: level === 'easy' || level === 'normal' ? null
      : s => engine.allLegalMoves(s, s.turn)
        .filter(m => s.board[m.to])
        .sort((a, b) => +s.board[b.to][1] - +s.board[a.to][1]),
    ...conf,
  })
  return r.move ? { from: r.move.from, to: r.move.to } : null
}

function foeOf(p) { return p === 1 ? 2 : 1 }
