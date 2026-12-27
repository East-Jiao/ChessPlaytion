import { chromium } from 'playwright-core'
import express from 'express'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { GAME_KEYS } from '../src/games/registry.js'
import { packs } from '../src/puzzles/index.js'

const app=express()
const toy=process.argv.includes('--toy')
const mount=toy?'/nested/toy/':'/'
if (toy) {
  // 直接从最终 ZIP 提供文件，避免 dist-toy 中有未被打包的资源导致误判。
  const zip=unzipSync(readFileSync('release/qige-toy.zip'))
  for(const [name,data] of Object.entries(zip)) {
    app.get(mount+name,(_,res)=>res.type(extname(name)).send(Buffer.from(data)))
  }
} else app.use(mount,express.static('dist'))
const server=createServer(app)
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+mount
const errors=[]
async function page(width,height,blockStorage=false) {
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
  p.setDefaultTimeout(6000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',msg=>{if(msg.type()==='error') console.error(msg.text())})
  p.on('websocket',ws=>errors.push(ws.url()))
  p.on('request',r=>{
    if (/^https?:/.test(r.url()) && !r.url().startsWith(base)) errors.push(r.url())
  })
  p.on('response',r=>{if(r.status()>=400) errors.push(r.url())})
  if(blockStorage) await p.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage disabled')}})
  })
  await p.goto(base+'index.html')
  await p.locator('.card').first().waitFor()
  assert.equal(await p.locator('.card').count(),5)
  assert.doesNotMatch(await p.locator('body').innerText(),/同屏|在线房间/)
  return p
}
async function snap(p,name) {
  await p.screenshot({path:'node_modules/.qa/'+name+'.png',fullPage:true,animations:'disabled'})
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
    [...document.querySelectorAll('.card,.level,.start,.board-frame,.ops button')].every(e=>{
      const r=e.getBoundingClientRect()
      return r.left>=-1 && r.right<=innerWidth+1
    })),name+' 超出屏幕')
}
const button=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const op=(p,name)=>button(p.locator('.ops'),name)
async function play(p,key,move) {
  if(typeof move==='number') return p.locator('.point').nth(move).click()
  const cells=p.locator(key==='chess'?'.sq':'.point')
  const [from,to,promo]=move
  await cells.nth(from).click()
  assert.ok(await p.locator('.target').count(),key+' 无合法落点 '+move)
  await cells.nth(to).click()
  if(promo) await p.locator('.promo .opt').nth('qrbn'.indexOf(promo)).click()
}
async function challenge(p,key) {
  await p.locator('.card').nth(GAME_KEYS.indexOf(key)).click()
  assert.equal(await p.locator('.trials').count(),Number(!!packs[key]))
  assert.equal(await p.locator('.option.levels button').count(),3)
  await button(p,'简单')
  if(key==='flight') await button(p,'4 人')
  if(key==='go') await button(p,'9 路')
  await button(p,'AI 挑战')
  await p.locator('.board-frame').waitFor()
  assert.match(await p.locator('.bar').innerText(),/AI 挑战 · 简单/)
  await snap(p,key)
  if(key==='flight') {
    // 固定第一次骰点，验证选机、起飞及悔棋回到选机阶段。
    await p.evaluate(()=>{
      const original=Math.random
      Math.random=()=>{Math.random=original;return .99}
    })
    await p.locator('.roll').click()
    await p.locator('.controls button').first().click()
    await p.locator('.log .row',{hasText:'1号起飞'}).waitFor()
    await op(p,'悔棋')
    assert.equal(await p.locator('.controls button').count(),4)
    await snap(p,'takeoff')
  } else {
    await play(p,key,({xiangqi:[54,45],chess:[52,36],go:40,gomoku:112})[key])
    await p.locator('.log .row span').nth(1).waitFor()
    await snap(p,key+'-ai')
  }
  await op(p,'悔棋')
  assert.equal(await p.locator('.log .row').count(),0)
  await p.locator('.back').click()
  await p.locator('.deck').waitFor()
  console.log('AI',key)
}
const ready=p=>p.locator('.ops button:enabled',{hasText:'提示'}).waitFor()
async function solve(p,key,index) {
  const line=packs[key][index].lines[0]
  for(let n=0;n<line.length;n+=2) {
    await ready(p)
    assert.equal(await p.locator('.log .row span').count(),n)
    await play(p,key,line[n])
  }
  await p.locator('.result').waitFor()
  assert.match(await p.locator('.result h2').innerText(),new RegExp('第 '+(index+1)+' 关通过'))
  assert.equal(await p.locator('.log .row span').count(),line.length)
  assert.equal(await p.locator('.marked').count(),0)
}
async function trials(p,key) {
  await p.locator('.card').nth(GAME_KEYS.indexOf(key)).click()
  await p.locator('.trials').click()
  const level=i=>p.locator('.level').nth(i)
  const done=()=>p.locator('.level.done').count()
  assert.equal(await p.locator('.level').count(),50)
  assert.equal(await done(),0)
  await snap(p,'levels-'+key)
  await p.locator('.intro button').click()
  await button(p,'玩法')
  await p.locator('.tools dialog[open]',{hasText:'自动应招'}).waitFor()
  await button(p,'知道了')
  if(key==='go') {
    await p.locator('.marked').waitFor()
    await play(p,key,40)
    await p.locator('.mission .error').waitFor()
    assert.equal(await p.locator('.log .row').count(),0)
  }
  await op(p,'提示')
  await p.locator(key==='go'?'.solve-hint':'.hint-to').waitFor()
  await snap(p,'hint-'+key)
  await op(p,'重试')
  assert.equal(await p.locator('.hint-to,.solve-hint').count(),0)
  await solve(p,key,0)
  await p.locator('.result .primary').click()
  assert.match(await p.locator('.bar').innerText(),/第 2 关/)
  await p.locator('.back').click()
  assert.equal(await done(),1)
  if(key==='chess') {
    const promo=packs[key].findIndex(p=>p.lines[0].some((m,i)=>i%2===0&&m[2]))
    assert.ok(promo>0 && promo<49)
    await level(promo).click()
    await solve(p,key,promo)
    await button(p,'查看棋盘')
    await p.locator('.result').waitFor({state:'hidden'})
    await p.locator('.back').click()
  }
  await level(49).click()
  const move=packs[key][49].lines[0][0]
  await play(p,key,move)
  await op(p,'重试')
  await p.waitForTimeout(560)
  assert.equal(await p.locator('.log .row span').count(),0)
  await play(p,key,move)
  await ready(p)
  assert.equal(await p.locator('.log .row span').count(),2)
  await op(p,'悔棋')
  await solve(p,key,49)
  await snap(p,'win-'+key)
  await button(p.locator('.result'),'返回选关')
  const count=key==='chess'?3:2
  assert.equal(await done(),count)
  await p.reload()
  await p.locator('.card').nth(GAME_KEYS.indexOf(key)).click()
  assert.ok((await p.locator('.trials').innerText()).includes(count+'/50'))
  await p.locator('.trials').click()
  assert.equal(await done(),count)
  assert.match(await p.locator('.intro button').innerText(),/继续第 2 关/)
  await snap(p,'progress-'+key)
  await p.locator('.levels .back').click()
  console.log('闯关',key)
}
// 用和用户相同的点击流程，连过整本题集，验证最后一关与满进度重练。
async function completePack(key) {
  const p=await page(375,812)
  await p.locator('.card').nth(GAME_KEYS.indexOf(key)).click()
  await p.locator('.trials').click()
  await p.locator('.intro button').click()
  for(let i=0;i<packs[key].length;i++) {
    try {
      await solve(p,key,i)
      await p.locator('.result .primary').click()
      await p.locator('.result').waitFor({state:'hidden'})
    } catch(error) {
      throw new Error(key+' 第 '+(i+1)+' 关回放失败',{cause:error})
    }
  }
  assert.equal(await p.locator('.level.done').count(),50)
  await p.locator('.intro button',{hasText:'全部通关'}).click()
  assert.match(await p.locator('.bar').innerText(),/第 1 关/)
  await p.close()
  console.log('整套闯关通过',key,50)
}
try {
  const desktop=await page(1366,768)
  const mobile=await page(390,844)
  await snap(desktop,'home')
  await snap(mobile,'mobile')
  for(const key of GAME_KEYS) await challenge(['xiangqi','flight'].includes(key)?desktop:mobile,key)
  for(const key of Object.keys(packs)) await trials(key==='go'?mobile:desktop,key)
  const blocked=await page(320,640,true)
  await snap(blocked,'small')
  await blocked.locator('.trials').click()
  await blocked.locator('nav button').nth(2).click()
  await snap(blocked,'small-levels')
  await blocked.locator('.level').first().click()
  await solve(blocked,'go',0)
  await blocked.locator('.mission',{hasText:'仅本次有效'}).waitFor()
  if(toy) {
    const cover=await page(1280,720)
    await cover.addStyleTag({content:`
      .setup,.tools,.tick{display:none!important}
      .lobby header{height:305px}
      .lobby h1{font-size:140px}
      .lobby .english{font-size:20px}
      .lobby .land{height:580px}
      .lobby .sun{transform-origin:475px 104px;transform:scaleY(.62)}
      .lobby .deck .card[aria-pressed]{background:#fffdf6;border:1px solid #d4cbb7;box-shadow:0 12px 36px #41381c22}
      .lobby .card b{color:var(--ink)}
      .lobby:after{content:'三档 AI 挑战   ·   150 关残局';white-space:pre;display:block;text-align:center;
        font:bold 28px var(--serif);letter-spacing:6px;margin-top:50px;color:var(--jade)}
    `})
    await cover.screenshot({path:'release/qige-cover.jpg',type:'jpeg',quality:95,animations:'disabled'})
  }
  if(process.argv.includes('--all')) await Promise.all(Object.keys(packs).map(completePack))
  assert.deepEqual(errors,[])
  console.log('浏览器检查通过',mount)
} finally {
  await browser.close()
  server.close()
}
