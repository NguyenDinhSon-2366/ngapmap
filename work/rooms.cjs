const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')

;(async()=>{
 const url=process.env.NGAP_URL||'http://127.0.0.1:8046'
 const mode=process.env.ROOM_MODE||'enabled'
 const b=await chromium.launch({channel:'chrome'})
 try{
  if(mode==='disabled'){
   const ctx=await b.newContext({viewport:{width:390,height:844}})
   const p=await ctx.newPage()
   await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
   await p.goto(url)
   await p.click('[data-tab=sim]')
   await p.waitForSelector('#sim:visible')
   assert.equal(await p.locator('#roomPanel:visible').count(),0,'Room panel must be hidden when reportsEnabled=false')
   console.log('Rooms hidden when reportsEnabled=false: OK')
   await ctx.close()
   return
  }

  const ctxA=await b.newContext({viewport:{width:390,height:844}})
  const ctxB=await b.newContext({viewport:{width:390,height:844}})
  const a=await ctxA.newPage()
  const c=await ctxB.newPage()
  for(const p of [a,c]){
   p.setDefaultTimeout(8000)
   await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
   await p.goto(url)
   await p.click('[data-tab=sim]')
   await p.waitForSelector('#roomPanel:visible')
  }

  // Context A creates room
  await a.click('#roomCreate')
  await a.waitForSelector('#roomInviteCode:visible')
  const code=(await a.textContent('#roomInviteCode')).trim()
  assert.ok(code.length>=16,'Invite code should be high-entropy')

  // Context B joins room via POST form
  await c.fill('#roomCodeInput',code)
  await c.click('#roomJoin')
  await c.waitForSelector('#roomActive:visible')
  assert.equal(await c.locator('#roomInviteRow:visible').count(),0,'Non-host must not see invite code')

  // Host refreshes and sees 2/10 devices
  await a.click('#roomRefresh')
  await a.waitForFunction(()=>/2\/10/.test(document.querySelector('#roomBadge')?.textContent||''))

  // Both open map in the shared room and expand mobile sheet
  await a.click('#roomOpenMap')
  await c.click('#roomOpenMap')
  await a.waitForSelector('#handle:visible')
  await c.waitForSelector('#handle:visible')
  await a.click('#handle')
  await c.click('#handle')
  await a.waitForSelector('#vote0true:visible')
  await c.waitForSelector('#vote0true:visible')

  // Context A picks qualitative level and reports flood on zone 0
  await a.selectOption('#voteLevel','den_mat_ca')
  await a.click('#vote0true')
  await a.waitForSelector('.zone .quality:text-matches("1/2 thiết bị")')
  assert.match(await a.locator('.zone .quality').first().textContent(),/Đến mắt cá/)

  // Context B reports flood on zone 0 -> QUORUM=2 triggers Mâu thuẫn against dry sensor at minute 75 (or Đang ngập if wet)
  await c.click('#vote0true')
  await c.waitForSelector('.zone .quality:text-matches("2 mã thiết bị trong phòng thử")')
  const qualityB=await c.locator('.zone .quality').first().textContent()
  assert.match(qualityB,/Mâu thuẫn|2 mã thiết bị trong phòng thử/)

  // Host refreshes minute/data -> sees 2 mã thiết bị trong phòng thử
  await a.click('[data-tab=sim]')
  await a.click('#roomOpenMap')
  await a.click('#handle')
  await a.waitForSelector('.zone .quality:text-matches("2 mã thiết bị trong phòng thử")')
  console.log('Rooms 2 independent contexts QUORUM=2:',qualityB,'OK')

  // Leave room
  await c.click('[data-tab=sim]')
  await c.click('#roomLeave')
  await c.waitForSelector('#roomIdle:visible')
  await a.click('[data-tab=sim]')
  await a.click('#roomLeave')
  await a.waitForSelector('#roomIdle:visible')
  await ctxA.close()
  await ctxB.close()
 }finally{
  await b.close()
 }
})()
