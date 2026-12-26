import { pickMove as flightAI } from './flight/ai.js'
import { pickMove as gomokuAI } from './gomoku/ai.js'
import { pickMove as goAI } from './go/ai.js'
import { pickMove as chessAI } from './chess/ai.js'
import { pickMove as xiangqiAI } from './xiangqi/ai.js'

export const LEVELS = [
  { key: 'easy', name: '简单', hint: '新手陪练，常有松着' },
  { key: 'normal', name: '普通', hint: '会抓明显失误' },
  { key: 'hard', name: '困难', hint: '仔细推演，积极进攻' },
]

export const AI = {
  flight: { pickMove: flightAI },
  gomoku: { pickMove: gomokuAI },
  go: { pickMove: goAI },
  chess: { pickMove: chessAI },
  xiangqi: { pickMove: xiangqiAI },
}
