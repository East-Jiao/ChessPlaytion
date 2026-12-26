// 棋种注册表：前端与 Node 服务器共用（纯 ESM，无 DOM/Vue 依赖）
import * as flight from './flight/engine.js'
import * as gomoku from './gomoku/engine.js'
import * as go from './go/engine.js'
import * as chess from './chess/engine.js'
import * as xiangqi from './xiangqi/engine.js'

export const GAMES = {
  xiangqi: {
    key: 'xiangqi',
    name: '中国象棋',
    en: 'Xiangqi',
    desc: '楚河汉界，車馬炮对垒',
    engine: xiangqi,
    players: ['红方', '黑方'],
    sizes: null,
  },
  chess: {
    key: 'chess',
    name: '国际象棋',
    en: 'Chess',
    desc: '王车易位，黑白博弈',
    engine: chess,
    players: ['白方', '黑方'],
    sizes: null,
  },
  go: {
    key: 'go',
    name: '围棋',
    en: 'Go',
    desc: '十九路纵横，黑白天地',
    engine: go,
    players: ['黑方', '白方'],
    sizes: [19, 13, 9],
  },
  gomoku: {
    key: 'gomoku',
    name: '五子棋',
    en: 'Gomoku',
    desc: '五连成线，先至者胜',
    engine: gomoku,
    players: ['黑方', '白方'],
    sizes: null,
  },
  flight: {
    key: 'flight', name: '飞行棋', en: 'Aeroplane', desc: '掷骰启航，四机归队',
    engine: flight, players: flight.NAMES, sizes: null,
  },
}

export const GAME_KEYS = Object.keys(GAMES)

// 本局已认输的队伍可以离开。重开时仍需所有座位有人。
export function playersReady(seats, state) {
  return seats.length > 0 && seats.every((connected, index) =>
    connected || (!state.over && state.retired?.includes(index + 1)))
}
