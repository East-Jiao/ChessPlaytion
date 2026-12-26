import { chromium } from 'playwright-core'
import express from 'express'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { attachRooms } from '../server/rooms.mjs'
import assert from 'node:assert/strict'

const app = express()
const toy = process.argv.includes('--toy')
const mount = toy ? '/nested/toy/' : '/'
app.use(mount, express.static(toy ? 'dist-toy' : 'dist'))
const server = createServer(app)
const rooms = attachRooms(server)
const browser = await chromium.launch({channel:process.env.BROWSER || 'chrome',headless:true})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const url = 'http://127.0.0.1:'+server.address().port+mount+'index.html'
const errors = []
async function page(width,height) {
  const p = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400) errors.push(r.url())})
  await p.goto(url)
  await p.locator('.card').first().waitFor()
  return p
}
const snap = async(p,name)=>{
  await p.waitForTimeout(300)
  await p.screenshot({path:'node_modules/.qa/'+name+'.png',fullPage:true})
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
}
try {
  const desktop = await page(1366,768)
  await snap(desktop,'home')
  if(toy && !await desktop.getByText('在线房间').count()) assert.equal(rooms.clients.size,0)
  const mobile = await page(390,844)
  await snap(mobile,'mobile')
  const button = (p,name) => p.getByRole('button',{name,exact:true}).click()
  for(const [i,board] of ['xiangqi','chess','go','gomoku','flight'].entries()){
    const p = i===0 || i===4 ? desktop : mobile
    await p.locator('.card').nth(i).click()
    await button(p,'同屏对战')
    if(i===4) await button(p,'4 人')
    await button(p,'开始对弈')
    await p.locator('.board-frame').waitFor()
    await snap(p,board)
    if(i<2){
      const cells=p.locator(i===0?'.point':'.sq')
      await cells.nth(i===0?54:52).click()
      assert.ok(await p.locator('.target').count())
      await cells.nth(i===0?45:36).click()
    } else if(i<4) await p.locator('.point').nth(55).click()
    else await button(p,'掷骰子')
    await p.locator('.ops button',{hasText:'悔棋'}).click()
    await p.locator('.back').click()
    await p.locator('.deck').waitFor()
  }
  const flight=await page(360,780)
  await flight.locator('.card').last().click()
  await button(flight,'同屏对战')
  await button(flight,'4 人')
  await button(flight,'开始对弈')
  await flight.emulateMedia({reducedMotion:'no-preference'})
  for(let n=0;n<120 && !await flight.locator('.controls button').count();n++){
    await button(flight,'掷骰子')
  }
  await snap(flight,'takeoff')
  await flight.locator('.controls button').first().click()
  await flight.locator('.row',{hasText:'1号起飞'}).waitFor()
  await button(flight,'悔棋')
  assert.equal(await flight.locator('.controls button').count(),4)

  const go=await page(390,844)
  await go.locator('.card').nth(2).click()
  await button(go,'同屏对战')
  await button(go,'9 路')
  await button(go,'开始对弈')
  await go.locator('.point').nth(0).click()
  await button(go,'停着')
  await button(go,'停着')
  await go.locator('.point').nth(0).click()
  await button(go,'确认数子')
  await button(go,'同意结算')
  await go.locator('.result').waitFor()
  await go.locator('.result .primary').click()
  await go.locator('.result').waitFor({state:'hidden'})
  await mobile.locator('.card').nth(3).click()
  await button(mobile,'开始对弈')
  await mobile.locator('.point').nth(112).click()
  await mobile.locator('.stone.white:visible').first().waitFor()
  await snap(mobile,'ai')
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
      .lobby:after{content:'同屏对弈   ·   三档 AI 挑战';white-space:pre;display:block;text-align:center;
        font:bold 28px var(--serif);letter-spacing:6px;margin-top:50px;color:var(--jade)}
    `})
    await cover.screenshot({path:'release/qige-cover.jpg',type:'jpeg',quality:95,animations:'disabled'})
  }
  if(!toy){
    const p=desktop
    await p.locator('.card').nth(3).click()
    await button(p,'在线房间')
    await button(p,'创建房间')
    const code=(await p.locator('.room b').innerText()).slice(-4)
    const other=await page(375,812)
    await button(other,'在线房间')
    await other.locator('input').fill(code)
    await button(other,'加入房间')
    await other.locator('.room').waitFor()
    await p.locator('.point').nth(112).click()
    await other.locator('.stone.black:visible').waitFor()
    await other.reload()
    await other.locator('.stone.black:visible').waitFor()
    await other.locator('.point').nth(111).click()
    await p.locator('.stone.white:visible').waitFor()
    await snap(p,'online')
  }
  assert.deepEqual(errors,[])
  console.log('浏览器检查通过',mount)
} finally {
  await browser.close()
  rooms.close()
  server.close()
}
