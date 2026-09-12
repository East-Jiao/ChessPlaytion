// 引擎规则自测：node scripts/test-engines.mjs
import { GAMES } from '../src/games/registry.js'

let failed = 0
const ok = (cond, label) => {
  console.log(`${cond ? '✓' : '✗'} ${label}`)
  if (!cond) failed++
}
const chess = GAMES.chess.engine
const xiangqi = GAMES.xiangqi.engine
const go = GAMES.go.engine
const gomoku = GAMES.gomoku.engine

// ── 国际象棋 ──
{
  let s = chess.createState()
  const mv = (from, to, promo) => {
    const r = chess.applyAction(s, { from, to, promo })
    if (!r.ok) throw new Error(`chess move rejected: ${from}->${to} ${r.error}`)
    s = r.state
  }
  const i = (f, r) => (8 - r) * 8 + FILES.indexOf(f)
  const FILES = 'abcdefgh'
  // 愚人将：1.f3 e5 2.g4 Qh4#
  mv(i('f', 2), i('f', 3)); mv(i('e', 7), i('e', 5))
  mv(i('g', 2), i('g', 4)); mv(i('d', 8), i('h', 4))
  ok(s.over && s.winner === 2 && s.resultText.includes('将死'), `国象 愚人将将死 (${s.moves.join(' ')})`)
  ok(s.moves[3] === 'Qh4#', `国象 SAN 记谱含 # (${s.moves[3]})`)

  // 过路兵：构造白兵双步后黑兵吃过路兵
  s = chess.createState()
  s.board.fill(null)
  s.board[i('e', 1)] = 'wK'; s.board[i('e', 8)] = 'bK'
  s.board[i('e', 2)] = 'wP'; s.board[i('d', 4)] = 'bP'
  s.turn = 1
  mv(i('e', 2), i('e', 4)) // 双步 → 过路兵目标 e3
  ok(s.ep === i('e', 3), '国象 双步后设置过路兵格')
  mv(i('d', 4), i('e', 3)) // 黑吃过路兵
  ok(s.board[i('e', 3)] === 'bP' && s.board[i('e', 4)] === null, '国象 吃过路兵生效')

  // 王车易位
  s = chess.createState()
  s.board.fill(null)
  s.board[i('e', 1)] = 'wK'; s.board[i('h', 1)] = 'wR'; s.board[i('a', 1)] = 'wR'
  s.board[i('e', 8)] = 'bK'; s.board[i('a', 8)] = 'bR'; s.board[i('h', 8)] = 'bR'
  s.turn = 1
  mv(i('e', 1), i('g', 1))
  ok(s.board[i('g', 1)] === 'wK' && s.board[i('f', 1)] === 'wR', '国象 短易位落子')

  // 三次重复和棋
  s = chess.createState()
  for (let k = 0; k < 2 && !s.over; k++) {
    mv(i('g', 1), i('f', 3)); mv(i('g', 8), i('f', 6))
    mv(i('f', 3), i('g', 1)); mv(i('f', 6), i('g', 8))
  }
  ok(s.over && s.resultText.includes('三次重复'), `国象 三次重复判和 (${s.resultText})`)
}

// ── 中国象棋 ──
{
  const W = 9
  const i = (x, y) => y * W + x
  let s = xiangqi.createState()
  const mv = (from, to) => {
    const r = xiangqi.applyAction(s, { from, to })
    if (!r.ok) throw new Error(`xiangqi move rejected: ${from}->${to} ${r.error}`)
    s = r.state
  }
  // 开局当头炮：炮二平五
  mv(i(7, 7), i(4, 7))
  ok(s.moves[0] === '炮二平五', `象棋 中文记谱（${s.moves[0]}）`)
  // 马二进三
  s = xiangqi.createState()
  mv(i(7, 9), i(6, 7))
  ok(s.moves[0] === '馬二进三', `象棋 马走日记谱（${s.moves[0]}）`)

  // 将帅照面：四路上有红车阻挡，红车平开会形成照面 → 非法；沿四路平移 → 合法
  s = xiangqi.createState()
  s.board.fill(null)
  s.board[i(4, 0)] = 'bK'; s.board[i(4, 9)] = 'rK'; s.board[i(4, 5)] = 'rR'
  s.turn = 1
  const rOff = xiangqi.applyAction(s, { from: i(4, 5), to: i(3, 5) })
  ok(!rOff.ok, '象棋 红车平开形成照面被拒')
  const rAlong = xiangqi.applyAction(s, { from: i(4, 5), to: i(4, 3) })
  ok(rAlong.ok, '象棋 红车沿四路推进（仍阻挡）合法')

  // 双车将死
  s = xiangqi.createState()
  s.board.fill(null)
  s.board[i(4, 0)] = 'bK'
  s.board[i(0, 0)] = 'rR'
  s.board[i(1, 1)] = 'rR'
  s.board[i(4, 9)] = 'rK'
  s.turn = 2
  const any = xiangqi.allLegalMoves(s, 2)
  ok(any.length === 0, `象棋 黑方被双车绝杀（合法走法 ${any.length}）`)
  const applyAny = xiangqi.applyAction(s, { from: i(4, 0), to: i(4, 1) })
  ok(!applyAny.ok, '象棋 送将走法被拒绝')
}

// ── 围棋 ──
{
  const S = 9
  const i = (x, y) => y * S + x
  let s = go.createState({ size: S })
  const act = a => {
    const r = go.applyAction(s, a)
    if (!r.ok) throw new Error(`go action rejected: ${JSON.stringify(a)} ${r.error}`)
    s = r.state
  }
  // 提子与自杀
  s = go.createState({ size: S })
  s.board[i(1, 1)] = 2
  // 黑把 (1,1) 围到只剩 (1,2) 一口气，同时 (1,2) 周围也是黑
  for (const [x, y] of [[0, 1], [2, 1], [1, 0], [0, 2], [2, 2], [1, 3]]) s.board[i(x, y)] = 1
  s.turn = 2
  const suicide = go.applyAction(s, { at: i(1, 2) }) // 白填自己最后两口气的交汇点 → 整块无气
  ok(!suicide.ok, '围棋 自杀禁着点被拒')
  s.turn = 1
  const cap = go.applyAction(s, { at: i(1, 2) }) // 黑断气提白一子
  ok(cap.ok && cap.state.captures[1] === 1, '围棋 提子计数')

  // 打劫：经典劫形，黑提劫后白立即回提应被 superko 拒绝
  s = go.createState({ size: S })
  const put = (x, y, p) => { s.board[i(x, y)] = p }
  put(3, 3, 1); put(4, 2, 1); put(5, 3, 1)          // 黑
  put(4, 3, 2); put(3, 4, 2); put(5, 4, 2); put(4, 5, 2) // 白（劫石在 (4,3)）
  s.hashes.push(s.board.join('')) // 直接构造的局面也要入局面历史
  s.turn = 1
  const take = go.applyAction(s, { at: i(4, 4) })   // 黑提劫
  ok(take.ok && take.state.captures[1] === 1, '围棋 黑提劫成功')
  const back = go.applyAction(take.state, { at: i(4, 3) }) // 白立即回提 → 全局同形
  ok(!back.ok, '围棋 全局同形（劫）禁止立即回提')
}

// ── 五子棋 ──
{
  let s = gomoku.createState()
  const act = at => {
    const r = gomoku.applyAction(s, { at })
    if (!r.ok) throw new Error(`gomoku rejected ${at}`)
    s = r.state
  }
  act(112); act(113); act(97); act(128); act(82); act(143); act(67); act(158); act(52)
  ok(s.over && s.winner === 1 && s.winLine.length === 5, `五子棋 黑五连获胜 (${s.resultText})`)
}

// ── 斗兽棋 ──
{
  const jungle = GAMES.jungle.engine
  const W = 7
  const i = (x, y) => y * W + x
  let s = jungle.createState()
  ok(s.board.filter(Boolean).length === 16, '斗兽棋 初始 16 枚棋子')
  const ranksOf = p => s.board.filter(x => x && (x[0] === 'b' ? 1 : 2) === p).map(x => +x[1]).sort().join(',')
  ok(ranksOf(1) === '1,2,3,4,5,6,7,8' && ranksOf(2) === '1,2,3,4,5,6,7,8', '斗兽棋 每方八种兽各一枚（象狮虎豹狼狗猫鼠）')

  // 狮虎跳河：红狮放到 (1,2)，向下跳过河 (1,3..5) 落 (1,6)（蓝狼处，跳吃）
  s = jungle.createState(); s.turn = 2
  s.board[i(2, 2)] = null
  s.board[i(1, 2)] = 'r7'
  ok(jungle.legalMovesFrom(s, i(1, 2)).some(m => m.to === i(1, 6)), '斗兽棋 狮跳河并跳吃对岸')
  // 河中鼠阻挡
  s.board[i(1, 4)] = 'b1'
  ok(!jungle.legalMovesFrom(s, i(1, 2)).some(m => m.to === i(1, 6)), '斗兽棋 河中鼠阻挡狮虎跳河')

  // 鼠吃象（岸上）、象不能吃鼠
  s = jungle.createState(); s.turn = 1
  s.board[i(0, 5)] = 'r8'
  ok(jungle.legalMovesFrom(s, i(0, 6)).some(m => m.to === i(0, 5)), '斗兽棋 岸上鼠吃象')
  ok(!jungle.legalMovesFrom(s, i(0, 5)).some(m => m.to === i(0, 6)), '斗兽棋 象不能吃鼠')
  // 水陆不互吃：鼠在水中，岸上猫不能吃它
  s = jungle.createState(); s.turn = 1
  s.board[i(1, 3)] = 'r1' // 红鼠入水
  s.board[i(0, 3)] = 'b2' // 蓝猫在岸相邻
  ok(!jungle.legalMovesFrom(s, i(0, 3)).some(m => m.to === i(1, 3)), '斗兽棋 岸上猫不能吃水中鼠')

  // 陷阱：敌子入我方陷阱战力归零，任何己方兽可吃
  s = jungle.createState(); s.turn = 1
  s.board[i(3, 7)] = 'r1'   // 红鼠进入蓝方陷阱
  s.board[i(4, 7)] = 'b3'   // 蓝狗相邻
  ok(jungle.legalMovesFrom(s, i(4, 7)).some(m => m.to === i(3, 7)), '斗兽棋 陷阱中敌子可被任意己方兽吃')

  // 陷阱中的兽主动攻击时战力为 0（不能吃子，只能走空格）
  s = jungle.createState(); s.turn = 2
  s.board[i(3, 7)] = 'r3'   // 红狗困在蓝方陷阱
  s.board[i(4, 7)] = 'b2'   // 蓝猫相邻（战力低于狗）
  ok(!jungle.legalMovesFrom(s, i(3, 7)).some(m => m.to === i(4, 7)), '斗兽棋 陷阱中的兽主动攻击战力归零（不能吃邻格的猫）')
  ok(jungle.legalMovesFrom(s, i(3, 7)).some(m => m.to === i(3, 6)), '斗兽棋 陷阱中的兽仍可走出空格')

  // 己方穴不可进 + 进对方穴获胜
  s = jungle.createState(); s.turn = 2
  ok(!jungle.legalMovesFrom(s, i(1, 1)).some(m => m.to === i(3, 0)), '斗兽棋 己方兽穴不可进入')
  s = jungle.createState(); s.turn = 1
  s.board[i(3, 1)] = 'b2' // 蓝猫进入红方陷阱格，紧邻红穴
  const den = jungle.applyAction(s, { from: i(3, 1), to: i(3, 0) })
  ok(den.ok && den.state.over && den.state.winner === 1 && den.state.resultText.includes('兽穴'), '斗兽棋 攻入敌方兽穴获胜')

  // 50 步无进展判和（红猫 (5,1)→(4,1) 空步）
  s = jungle.createState(); s.turn = 2; s.quiet = 49
  const quietDraw = jungle.applyAction(s, { from: i(5, 1), to: i(4, 1) })
  ok(quietDraw.ok && quietDraw.state.over && quietDraw.state.winner === 0, '斗兽棋 50 步无进展判和')
}

// ── 跳棋 ──
{
  const chk = GAMES.checkers.engine
  let s = chk.createState()
  ok(chk.CELLS.length === 121, '跳棋 棋盘 121 孔')
  ok(s.board.filter(v => v === 1).length === 10 && s.board.filter(v => v === 2).length === 10, '跳棋 双方各 10 子')

  const at = (q, r) => chk.CELLS.findIndex(c => c.q === q && c.r === r)
  // 一步（营边红子向中心走）
  s = chk.createState()
  ok(chk.legalMovesFrom(s, at(-1, 5)).some(m => m.to === at(-1, 4)), '跳棋 相邻一步')
  // 单跳（隔一子）
  s = chk.createState(); s.board.fill(0)
  s.board[at(0, 0)] = 1; s.board[at(0, 1)] = 2
  ok(chk.legalMovesFrom(s, at(0, 0)).some(m => m.to === at(0, 2) && m.jump), '跳棋 隔子单跳')
  // 连跳
  s.board[at(0, 3)] = 2
  const chain = chk.legalMovesFrom(s, at(0, 0)).map(m => m.to)
  ok(chain.includes(at(0, 4)), '跳棋 连续跳（两连跳）')
  // 不可落在出发点（BFS 不含起点）与不可回己方营
  s = chk.createState()
  const allTargets = chk.allLegalMoves(s, 1).map(m => m.to)
  ok(!allTargets.some(t => chk.CELLS[t].camp === s.camps[0]), '跳棋 不可落回己方出发营')

  // 多人营位配置
  s = chk.createState({ count: 6 })
  ok(s.count === 6 && s.camps.length === 6 && s.board.filter(v => v >= 1).length === 60, '跳棋 六人局 60 子各营 10 子')
  ok(chk.targetCampOf(s, 1) === 0 && chk.targetCampOf(s, 2) === 1, '跳棋 六人局目标为正对面营')
  s = chk.createState({ count: 3 })
  ok(s.camps.join(',') === '3,1,5' && chk.targetCampOf(s, 1) === 0 && chk.targetCampOf(s, 2) === 4 && chk.targetCampOf(s, 3) === 2, '跳棋 三人局目标为对面空营')
  s = chk.createState({ count: 4 })
  ok(s.board.filter(v => v >= 1).length === 40 && [2, 5].every(c => s.camps.includes(c) === false), '跳棋 四人局空两个相对营')

  // 完成排名后跳过该玩家
  s = chk.createState({ count: 3 })
  s.finished = [1]
  ok(!chk.allLegalMoves(s, 1).length, '跳棋 完成者不再有走法')

  // 占满对面营获胜：9 子已在对营，最后一子从营外一步进营（2 人局）
  s = chk.createState()
  s.board.fill(0)
  const targetCell = chk.CAMP_CELLS[0].find(i => chk.CELLS[i].q === 3 && chk.CELLS[i].r === -5)
  for (const i of chk.CAMP_CELLS[0]) if (i !== targetCell) s.board[i] = 1
  const fromCell = chk.CELLS.findIndex(c => c.q === 3 && c.r === -4)
  s.board[fromCell] = 1
  s.turn = 1
  const won = chk.applyAction(s, { from: fromCell, to: targetCell })
  ok(won.ok && won.state.over && won.state.winner === 1 && won.state.resultText.includes('占满对面营'), '跳棋 占满对面营获胜')
}

// ── AI 四档（合法性 + 档间可对弈） ──
{
  const { AI } = await import('../src/games/ai.js')
  const LEVELS = ['easy', 'normal', 'hard', 'master']
  const goState = { size: 9 }

  for (const key of Object.keys(AI)) {
    for (const level of LEVELS) {
      const engine = GAMES[key].engine
      const s = engine.createState(key === 'go' ? goState : {})
      const a = AI[key].pickMove(s, level)
      ok(a !== null && a !== undefined, `AI ${key}/${level} 有应手`)
      if (key === 'go') {
        ok(a && (a.pass || s.board[a.at] === 0), `AI go/${level} 落点合法`)
        continue
      }
      if (key === 'gomoku') {
        ok(a && s.board[a.at] === 0, `AI gomoku/${level} 落点合法`)
        continue
      }
      const legal = engine.allLegalMoves(s, s.turn)
      ok(a && legal.some(m => m.from === a.from && m.to === a.to), `AI ${key}/${level} 走法合法`)
    }
  }

  // 快速自对弈冒烟：普通 vs 普通，走法全程合法
  const sim = async (key, plies = 30) => {
    const engine = GAMES[key].engine
    let s = engine.createState(key === 'go' ? goState : {})
    for (let k = 0; k < plies && !s.over; k++) {
      const a = AI[key].pickMove(s, 'normal')
      if (!a) break
      const r = engine.applyAction(s, a)
      if (!r.ok) throw new Error(`${key} 非法走法 ${JSON.stringify(a)}: ${r.error}`)
      s = r.state
    }
    return s
  }
  for (const key of ['jungle', 'checkers']) {
    const s = await sim(key, 24)
    ok(true, `AI ${key} 自对弈 24 手全程合法`)
    void s
  }
}

console.log(failed === 0 ? '\n引擎自测全部通过 ✔' : `\n${failed} 项未通过 ✗`)
process.exitCode = failed === 0 ? 0 : 1
