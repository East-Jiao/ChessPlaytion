// 每架飞机只存相对步数。-1 为机库，0 为起点，0..50 共用环道，51..56 为专属跑道。
export const FINISH = 56
export const NAMES = ['红队', '蓝队', '绿队', '黄队']
export const serverTurn = state => state.turn
export const quadrant = (state, seat) => state.count === 2 ? (seat - 1) * 2 : seat - 1
export const ring = (state, seat, step) =>
  step < 0 || step > 50 ? null : (quadrant(state, seat) * 13 + step) % 52

export function createState({ count = 2 } = {}) {
  if (![2, 3, 4].includes(count)) count = 2
  return {
    count, turn: 1, dice: 0, lastRoll: 0, streak: 0, retired: [],
    planes: Array.from({ length: count }, () => [-1, -1, -1, -1]),
    moves: [], lastMove: null, lastCaptures: [], over: false, winner: 0, resultText: '',
  }
}

export function legalPlanes(state) {
  if (state.over || !state.dice) return []
  return state.planes[state.turn - 1].flatMap((step, i) =>
    step !== FINISH && (step >= 0 || state.dice === 6) ? [i] : [])
}

// 每个落点均可撞机。飞跃入口优先，直达入口可飞后再跳，跳进入口只飞一次。
export function route(from, dice) {
  if (from === -1) return [0]
  const step = FINISH - Math.abs(FINISH - from - dice)
  if (step === 20) return [20, 32, 36]
  if (step === 16) return [16, 20, 32]
  if (step <= 44 && step % 4 === 0) return [step, step + 4]
  return [step]
}

function next(s) {
  do { s.turn = s.turn % s.count + 1 } while (s.retired.includes(s.turn))
  s.streak = s.dice = 0
}

const reject = error => ({ ok: false, error })
const accept = state => ({ ok: true, state })
function win(s, seat) {
  s.winner = seat
  s.over = true
  s.dice = 0
  s.resultText = NAMES[seat - 1] + '获胜'
}

export function retire(state, seat) {
  if (state.over || !state.planes[seat - 1] || state.retired.includes(seat)) return reject('不能重复认输')
  const s = { ...state, retired: [...state.retired, seat], planes: state.planes.slice(),
    moves: [...state.moves, NAMES[seat - 1] + '认输'], lastCaptures: [], lastMove: null }
  s.planes[seat - 1] = [-1, -1, -1, -1]
  if (s.turn === seat) next(s)
  if (s.retired.length === s.count - 1) win(s, s.turn)
  return accept(s)
}

// 只允许环境注入随机源，联机点数完全在服务器产生。
export function applyAction(state, action, roll = () => Math.floor(Math.random() * 6) + 1) {
  if (state.over) return reject('对局已结束')
  const { turn, dice } = state
  if (action.resign) return retire(state, turn)
  const name = NAMES[turn - 1]
  const s = { ...state, lastMove: null, lastCaptures: [] }
  if (action.roll === true) {
    if (dice || Object.keys(action).length !== 1) return reject('请先选飞机')
    s.dice = s.lastRoll = roll()
    if (!Number.isInteger(s.dice) || s.dice < 1 || s.dice > 6) return reject('点数无效')
    if (s.dice === 6) s.streak++
    if (s.streak === 3 || !legalPlanes(s).length) {
      s.moves = [...state.moves, name + ' · ' + s.dice + (s.streak === 3 ? ' 连续三次六，跳过' : ' 无法起飞')]
      next(s)
    }
    return accept(s)
  }
  const plane = action.plane
  if (!legalPlanes(state).includes(plane)) return reject('请选择可移动的飞机')
  const from = state.planes[turn - 1][plane]
  const path = route(from, dice)
  const to = path.at(-1)
  s.planes = state.planes.map(row => row.slice())
  for (const step of path) {
    const tile = ring(state, turn, step)
    if (tile === null) continue
    s.planes.forEach((row, index) => {
      if (index + 1 === turn) return
      row.forEach((pos, i) => {
        if (ring(state, index + 1, pos) !== tile) return
        s.lastCaptures.push({ seat: index + 1, plane: i, pos })
        row[i] = -1
      })
    })
  }
  s.planes[turn - 1][plane] = to
  s.lastMove = { turn, plane, from, path, to }
  const event = from === -1 ? '起飞' : to === FINISH ? '抵达' : from + dice > FINISH ? '折返'
    : path.length === 3 ? '飞跃' : path.length === 2 ? '跳格' : '前进'
  const hit = s.lastCaptures.length ? ' 撞回' + s.lastCaptures.length + '架' : ''
  s.moves = [...state.moves, name + ' · ' + dice + '  ' + (plane + 1) + '号' + event + hit]
  s.dice = 0
  if (s.planes[turn - 1].every(p => p === FINISH)) win(s, turn)
  else if (dice !== 6) next(s)
  return accept(s)
}
