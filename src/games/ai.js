// AI 汇总：六个棋种 × 四档难度（简单 / 普通 / 困难 / 无法战胜）
// 统一入口 pickMove(state, level)。困难/无法战胜档由「多重卷积评估器 cnn.js + α-β 搜索 search.js」驱动。
import { pickMove as gomokuAI } from './gomoku/ai.js'
import { pickMove as goAI } from './go/ai.js'
import { pickMove as chessAI } from './chess/ai.js'
import { pickMove as xiangqiAI } from './xiangqi/ai.js'
import { pickMove as jungleAI } from './jungle/ai.js'
import { pickMove as checkersAI } from './checkers/ai.js'

export const LEVELS = [
  { key: 'easy', name: '简单', hint: '新手陪练，常有松着' },
  { key: 'normal', name: '普通', hint: '会抓明显失误' },
  { key: 'hard', name: '困难', hint: '卷积评估 + 战术搜索' },
  { key: 'master', name: '无法战胜', hint: '深算多卷积，全力以赴' },
]

export const AI = {
  gomoku: { pickMove: gomokuAI },
  go: { pickMove: goAI },
  chess: { pickMove: chessAI },
  xiangqi: { pickMove: xiangqiAI },
  jungle: { pickMove: jungleAI },
  checkers: { pickMove: checkersAI },
}
