const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')

;(async()=>{
 const url=process.env.NGAP_URL||'http://127.0.0.1:8047'
 const mode=process.env.ADMIN_MODE||'enabled'
 const password=process.env.ADMIN_PASS||''
 const b=await chromium.launch({channel:'chrome'})
 try{
  const ctx=await b.newContext({viewport:{width:1280,height:800}})
  const p=await ctx.newPage()
  p.setDefaultTimeout(8000)
  if(mode==='disabled'){
   const res=await p.goto(url+'/admin')
   assert.equal(res.status(),404,'/admin must return 404 when hash is unset')
   console.log('Admin disabled -> 404: OK')
   await ctx.close()
   return
  }

  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))

  // Seed one report via solo API so moderation queue has an item
  const seedRes=await p.request.post(url+'/api/reports',{
   data:{scenario:1,seed:0,minute:10,zone:0,flooded:true,water_level:'den_mat_ca',session:'a'.repeat(32),device:'1234567890abcdef1234567890abcdef'}
  })
  assert.equal(seedRes.status(),200)

  const res=await p.goto(url+'/admin')
  assert.equal(res.status(),200)
  await p.waitForSelector('#loginForm:visible')
  await p.fill('#username','admin')
  await p.fill('#password',password)
  await p.click('#loginBtn')
  await p.waitForSelector('#adminApp:visible')

  // Overview
  await p.waitForSelector('#overviewGrid .stat')
  assert.match(await p.textContent('#overviewGrid'),/session_reports/)

  // Reports moderation (verify device is masked)
  await p.click('[data-panel="reports"]')
  await p.waitForSelector('#reportsTable table')
  const rText=await p.textContent('#reportsTable')
  assert.ok(!rText.includes('1234567890abcdef1234567890abcdef'),'Raw device ID must NOT appear')
  assert.match(rText,/\*\*\*abcdef/)
  await p.locator('#reportsTable button:has-text("Xác nhận")').first().click()
  await p.waitForFunction(()=>/verified/.test(document.querySelector('#reportsTable')?.textContent||''))

  // Create & activate config version
  await p.click('[data-panel="configs"]')
  await p.fill('#cfgKey','zone-test-e2e')
  await p.fill('#cfgPayload','{"note":"=SUM(1,2)"}')
  await p.fill('#cfgReason','e2e create')
  await p.click('#configForm button[type="submit"]')
  await p.waitForFunction(()=>/zone-test-e2e/.test(document.querySelector('#configsTable')?.textContent||''))
  await p.locator('#configsTable button:has-text("Kích hoạt")').first().click()
  await p.waitForFunction(()=>/active/.test(document.querySelector('#configsTable')?.textContent||''))

  // Issue immutable forecast log (F7) & verify CSV export 200
  await p.click('[data-panel="forecasts"]')
  await p.fill('#fcReason','=HYPERLINK("bad")')
  await p.click('#forecastForm button[type="submit"]')
  await p.waitForSelector('#forecastsTable table')
  const csvRes=await p.request.get(url+'/api/admin/forecasts?format=csv&limit=100')
  assert.equal(csvRes.status(),200)
  assert.match(csvRes.headers()['content-type']||'',/text\/csv/)

  // Audit log
  await p.click('[data-panel="audit"]')
  await p.waitForSelector('#auditTable table')
  const auditText=await p.textContent('#auditTable')
  assert.match(auditText,/report\.review/)
  assert.match(auditText,/config\.activate/)
  assert.match(auditText,/forecast\.issue/)

  // Logout & verify session revoked
  await p.click('#logoutBtn')
  await p.waitForSelector('#loginView:visible')
  const meAfter=await p.request.get(url+'/api/admin/me')
  assert.equal(meAfter.status(),401)
  assert.deepEqual(errors,[],'Unexpected page errors: '+JSON.stringify(errors))
  console.log('Admin E2E (overview, masked moderation, config, F7 CSV, audit, logout): OK')
  await ctx.close()
 }finally{
  await b.close()
 }
})()
