// 离线构题工具。生成后检查题面和解谱，浏览器无需搜索。
import { writeFileSync } from 'node:fs'
import { GAMES } from '../src/games/registry.js'
import { position,unpack } from '../src/puzzles/position.js'
import { solve } from './solve-puzzles.mjs'

const key = process.argv[2]
const e=GAMES[key].engine
let seed=83417
const rand=n=> Math.floor(((seed=seed*16807%2147483647)/2147483647)*n)
const one=a=>a[rand(a.length)]
const range=n=>Array.from({length:n},(_,i)=>i)

function layout(board, target) {
  const pieces={}
  board.forEach((p,i)=>{if(p) (pieces[p]??=[]).push(i)})
  return target===undefined ? {pieces} : {pieces,target}
}

function royals() {
  const cn=key==='xiangqi'
  const board=e.createState().board.fill(null)
  const all=range(board.length)
  function put(p,places=all) {
    const candidates=places.filter(i=>!board[i])
    if (candidates.length) board[one(candidates)]=p
  }
  if (cn) {
    put('bK',[3,4,5,12,13,14,21,22,23])
    put('rK',[66,67,68,75,76,77,84,85,86])
    for (let i=0; i<rand(3); i++) put('bA',[3,5,13,21,23])
    if (rand(2)) put('bB',[2,6,18,22,26,38,42])
    const army=one(['RN','RC','RR','NN','CNN','CCN','RNP','RCP','RNC','NCP','RPP','RCC','RNN','CNPP','RCPP','RNP'])
    for(const p of army) put('r'+p,range(p==='P'?36:rand(2)?54:90))
    for(const p of one(['','','N','C','R','CP','NP','P','PP','RNP'])) {
      put('b'+p,p==='P'?[27,29,31,33,35,36,38,40,42,44,...all.slice(45)]:all)
    }
  } else {
    const bk=one([0,1,2,3,4,5,6,7,8,9,14,15,16,23,24,31,32,39,40,47,48,55,56,63])
    put('bK',[bk])
    const distance=i=>Math.max(Math.abs(i%8-bk%8),Math.abs((i>>3)-(bk>>3)))
    put('wK',all.filter(i=>distance(i)>=2 && distance(i)<=4))
    for (const p of one(['Q','Q','RQ','QNP','BNR','RR','RB','BNN','QB','RP','RN','QBP','RNP','RN','RBP','RBN','QPP','PPN','RPP','BNP'])) {
      put('w'+p,p==='P'?all.slice(8,40):all)
    }
    for(const p of one(['','','','P','PP','NP','N','R','B','RP','NB','BP','RPP','NPP'])) {
      put('b'+p,all.filter(i=>distance(i)<5 && (p!=='P' || (i>=8 && i<56))))
    }
  }
  const puzzle=layout(board)
  const s=position(key,puzzle)
  if (e.checked(s,1)||e.checked(s,2)) return []
  return [puzzle]
}

function go() {
  // 在随机选定的角、边或中央实际落子，逐手由围棋引擎排除自杀和重复。
  let s=e.createState({size:9})
  const width=4+rand(3),height=4+rand(3)
  const x=one([0,9-width,rand(10-width)]),y=one([0,9-height,rand(10-height)])
  const area=range(width*height).map(i=>x+i%width+(y+Math.floor(i/width))*9)
  const turns=Math.floor(area.length*(.37+rand(42)/100))
  for(let n=0;n<turns;n++){
    const free=area.filter(i=>!s.board[i])
    const r=e.applyAction(s,{at:one(free)})
    if (r.ok) s=r.state
  }
  const out=[]
  for (const i of area) {
    if (s.board[i]!==2) continue
    const chain=e.chainOf(s.board,9,i)
    if (chain.libs>2 || i!==Math.min(...chain.stones)) continue
    out.push(layout(s.board,i))
  }
  return out
}

const quotas=key==='go' ? [10,12,12,10,6] : [12,18,15,5]
const groups=quotas.map(()=>[])
const seen=new Set()
const patterns=new Map()
const solutions=new Set()
const starters=new Map()
function quality(s,p,line) {
  let state=s
  for (const move of line) {
    const next=e.applyAction(state,unpack(move)).state
    if (key==='go' && state.turn===2 && !next.lastCaptures.length &&
        !e.chainOf(next.board,9,p.target).stones.includes(move)) return false
    state=next
  }
  const signature=state.moves.join(' ')
  if (solutions.has(signature)) return false
  const starter=key==='go'?p.target:s.board[line[0][0]]
  const tag=p.limit+'-'+starter
  const total=starters.get(tag)||0
  if (total >= (key==='go'?3:Math.ceil(quotas[p.limit-1]*.42))) return false
  starters.set(tag,total+1)
  solutions.add(signature)
  return true
}
let trials=0
while (groups.some((g,i)=>g.length<quotas[i]) && trials++<100000) {
  for(const p of (key==='go'?go():royals())) {
    const s=position(key,p)
    const target=key==='go'?e.chainOf(s.board,9,p.target):null
    if(target?.libs===1 && groups[0].length===quotas[0]) continue
    if(target?.libs===1 && target.stones.length===1 && groups[0].length>=2) continue
    const identity=s.board.join(',')
    if (seen.has(identity)) continue
    for(let limit=1;limit<=quotas.length;limit++) {
      const lines=solve(key,p,s,limit)
      if (!lines.length) continue
      const group=groups[limit-1]
      if (group.length===quotas[limit-1] || new Set(lines.map(l=>String(l[0]))).size!==1 || lines.length>6) break
      // 避免同一种兵力组合或同一段梯形追击反复出现。
      const theme=target? [target.stones.length,...lines[0].slice(1).map((v,i)=>Math.abs(v-lines[0][i]))].join(':')
        : s.board.filter(Boolean).sort().join('')
      const times=patterns.get(theme)||0
      if (times>=2 || !quality(s,{...p,limit},lines[0])) break
      patterns.set(theme,times+1)
      seen.add(identity)
      group.push({...p,limit,lines})
      console.log(key,trials,groups.map(g=>g.length).join('/'),theme)
      break
    }
  }
}
if (groups.flat().length!==50) throw Error('题目数量不足')
const levels=groups.flatMap(group=>group.sort((a,b)=>position(key,a).board.filter(Boolean).length-position(key,b).board.filter(Boolean).length))
writeFileSync('src/puzzles/'+key+'.json','[\n'+levels.map(p=>'  '+JSON.stringify(p)).join(',\n')+'\n]\n')
