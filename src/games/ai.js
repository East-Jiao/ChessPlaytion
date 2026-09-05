// AI 汇总：各棋种的入门级走法生成（仅本地 AI 模式使用，服务器不需要）
import { pickMove as gomokuAI } from './gomoku/ai.js'
import { pickMove as goAI } from './go/ai.js'
import { pickMove as chessAI } from './chess/ai.js'
import { pickMove as xiangqiAI } from './xiangqi/ai.js'

export const AI = {
  gomoku: { pickMove: gomokuAI },
  go: { pickMove: goAI },
  chess: { pickMove: chessAI },
  xiangqi: { pickMove: xiangqiAI },
}
