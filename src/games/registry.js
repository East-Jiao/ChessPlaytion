// 六种棋的注册表：前端与 Node 服务器共用（纯 ESM，无 DOM/Vue 依赖）
import * as gomoku from './gomoku/engine.js'
import * as go from './go/engine.js'
import * as chess from './chess/engine.js'
import * as xiangqi from './xiangqi/engine.js'
import * as jungle from './jungle/engine.js'
import * as checkers from './checkers/engine.js'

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
  jungle: {
    key: 'jungle',
    name: '斗兽棋',
    en: 'Jungle',
    desc: '鼠可克象，狮虎跳河',
    engine: jungle,
    players: ['蓝方', '红方'],
    sizes: null,
  },
  checkers: {
    key: 'checkers',
    name: '跳棋',
    en: 'Hop Chess',
    desc: '连跳搭桥，直捣对营',
    engine: checkers,
    players: ['红方', '蓝方', '绿方', '黄方', '紫方', '橙方'],
    sizes: null,
  },
}

export const GAME_KEYS = Object.keys(GAMES)
