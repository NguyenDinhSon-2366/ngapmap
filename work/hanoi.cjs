const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const url=process.env.NGAP_URL||'http://127.0.0.1:8045'
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 for(const [width,height] of [[375,812],[768,1024],[1440,900]]){
  const p=await b.newPage({viewport:{width,height}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(8000)
  await p.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort())
  await p.goto(url)
  await p.waitForSelector('#roads[data-ready]')
  await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
  const audit=async name=>{
   const issues=await p.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
   console.log(width,name,JSON.stringify(issues))
   assert(!issues.some(v=>['serious','critical'].includes(v[1])))
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await p.fill('#street','bach mai');await p.press('#street','Enter')
  await p.waitForFunction(()=>/Bạch Mai/.test(document.querySelector('#street').value))
  await p.click('#home')
  await p.click('#info');await audit('sources');await p.click('#close')
  await p.waitForSelector('#weather button')
  if(width<921)await p.click('#handle')
  assert(!/\bcm\b/i.test(await p.locator('body').innerText()))
  await audit('weather')
  // Máy chủ lỗi: trình duyệt tự gọi Open-Meteo; cả hai lỗi thì báo thiếu thời tiết.
  const baseHour=Math.floor(Date.now()/36e5)*36e5
  const hour=k=>new Date(baseHour+7*36e5+(k-30)*36e5).toISOString().slice(0,16),times=Array.from({length:96},(_,k)=>hour(k))
  const body={current:{time:hour(30),temperature_2m:21.5,relative_humidity_2m:80,wind_speed_10m:5,rain:0},
   minutely_15:{time:[hour(30)],rain:[0.4]},hourly:{time:times,rain:times.map((_,k)=>k===30?2:0),precipitation_probability:times.map(()=>10)}}
  await p.route('**/api/weather',r=>r.fulfill({status:503,json:{}}))
  await p.route('https://api.open-meteo.com/**',r=>r.fulfill({json:body,headers:{'access-control-allow-origin':'*'}}))
  await p.click('#retryWeather')
  await p.waitForFunction(()=>/21,5 °C/.test(document.querySelector('#weather').textContent))
  assert.match(await p.textContent('#weather'),/15p: 0,4 mm.*1 giờ qua: 2 mm/)
  assert.equal(await p.locator('#weather .hourly > div').count(),48)
  await p.unroute('https://api.open-meteo.com/**')
  await p.click('#retryWeather')
  await p.waitForFunction(()=>/Chưa tải được mưa/.test(document.querySelector('#weather').textContent))
  if(width<921)await p.click('#handle')
  const locations=[]
  let unavailable=false
  await p.route('https://api.open-meteo.com/**',r=>{
   const q=new URL(r.request().url()).searchParams
   locations.push([+q.get('latitude'),+q.get('longitude')])
   return unavailable?r.abort():r.fulfill({json:body})
  })
  await p.context().grantPermissions(['geolocation'])
  await p.context().setGeolocation({latitude:21.03018,longitude:105.79026})
  await p.click('#locate')
  await p.waitForSelector('#weather h1:text-matches("Vị trí của bạn")')
  assert.deepEqual(locations[locations.length-1],[21.03,105.79])
  await p.fill('#street','cau giay')
  await p.press('#street','Enter')
  await p.waitForSelector('#weather h1:text-matches("Cầu Giấy")')
  assert.deepEqual(locations[locations.length-1],[21.03314,105.79809])
  assert.equal(await p.locator('#weather .hourly > div').count(),48)
  assert(!/\bcm\b/i.test(await p.locator('body').innerText()))
  unavailable=true
  if(width<921)await p.click('#handle')
  await p.click('#retryWeather')
  await p.waitForFunction(()=>/Chưa tải được mưa.*Cầu Giấy/.test(document.querySelector('#weather')?.textContent||''))
  unavailable=false
  await p.click('#retryWeather')
  await p.waitForSelector('#weather h1:text-matches("Cầu Giấy")')
  assert.deepEqual(locations.slice(-2),[[21.03314,105.79809],[21.03314,105.79809]])
  if(width<921)await p.click('#handle')
  if(width===1440){
   const beforePan=locations.length
   const rect=await p.locator('#map').boundingBox()
   await p.mouse.move(300,rect.y+300)
   await p.mouse.down()
   await p.mouse.move(460,rect.y+350,{steps:10})
   await p.mouse.up()
   await p.waitForSelector('#checkAreaWeather:visible')
   assert.equal(locations.length,beforePan,'Dragging must NOT auto-fetch weather')
   await p.click('#checkAreaWeather')
   await p.waitForSelector('#weather h1:text-matches("Tâm bản đồ")')
   const c=await p.evaluate(()=>map.getCenter())
   assert.deepEqual(locations[locations.length-1],[+c.lat.toFixed(3),+c.lng.toFixed(3)])
   const slow='**/forecast?latitude=21.02686&**'
   await p.route(slow,()=>{})
   await p.fill('#street','le duc tho')
   const pending=p.waitForRequest(slow)
   await p.press('#street','Enter')
   const request=await pending
   const cancelled=p.waitForEvent('requestfailed',r=>r===request)
   await p.click('#home')
   await cancelled
  }else await p.click('#home')
  await p.waitForSelector('#weather h1:text-matches("Bách Khoa")')
  assert.deepEqual(locations[locations.length-1],[21.005,105.845])
  await p.unroute('**/api/weather')
  // Enter Academic mode to test historical replay and sample routes
  await p.click('[data-tab=sim]')
  await p.click('#openReplayMap')
  await p.waitForSelector('#geo[aria-busy=false]',{state:'attached'})
  const at=async m=>{
   await p.evaluate(m=>{const s=document.getElementById('minute');s.value=m;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))},m)
   await p.waitForTimeout(200)
   return p.textContent('#suggest')
  }
  assert.match(await at(30),/Đề xuất/)
  assert.match(await at(58),/Cân nhắc tránh Bạch Mai/)
  assert.match(await at(75),/Tránh Bạch Mai/)
  await p.selectOption('#event','14')
  await p.waitForSelector('#geo[aria-busy=false]',{state:'attached'})
  assert.match(await p.textContent('#fact'),/47.6/)
  await p.click('#suggest')
  if(width<921)await p.click('#handle')
  await p.selectOption('#destination','1')
  await p.waitForSelector('#geo[aria-busy=false]',{state:'attached'})
  assert.match(await p.textContent('#cards'),/Minh Khai/)
  await p.click('#demo');await p.click('#pause')
  for(let i=1;i<6;i++)await p.click('#next')
  await p.click('#exit')
  assert.deepEqual(errors,[])
  console.log(width,'hanoi OK')
  await p.close()
 }
 }finally{await b.close()}
})()
