const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const url=process.env.NGAP_URL||'http://127.0.0.1:8045'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const hour=k=>new Date(Date.UTC(2026,11,26)+k*36e5).toISOString().slice(0,16)
const times=Array.from({length:96},(_,k)=>hour(k))
const makeWeather=({rain=0,quarter=0,past1h=0,futurePeak=0,old=false}={})=>({
 current:{time:old?hour(10):new Date(Date.now()+7*36e5).toISOString().slice(0,16),temperature_2m:24.5,relative_humidity_2m:82,wind_speed_10m:8,rain},
 minutely_15:{time:[old?hour(10):'2020-01-01T00:00'],rain:[quarter]},
 hourly:{time:times,rain:times.map((_,k)=>k===30?past1h:(k===54?futurePeak:0)),precipitation_probability:times.map((_,k)=>k===54&&futurePeak>0?90:10)}
})
const a=[105.848,21.00324],b=[105.76305,20.96106]
const mkRoute=(via,names,distance,duration)=>({distance,duration,geometry:{type:'LineString',coordinates:[a,via,b]},legs:[{steps:names.map(name=>({name}))}]})
const osrmRoutes=[
 mkRoute([105.81,20.99655],['Đường Nguyễn Trãi','Quang Trung'],10400,1680),
 mkRoute([105.797,21.013],['Nguyễn Công Trứ'],9700,1440)
]

;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  // 1. Fresh session: default Hiện tại, 0 replay/results/geojson when online, rain now vs 48h, pan button, search disambiguation, Đến đây, 2 saved routes
  {
   const p=await browser.newPage({viewport:{width:360,height:640}})
   p.setDefaultTimeout(8000)
   const errors=[],apiCalls=[],omCalls=[],geoCalls=[],osrmCalls=[]
   p.on('pageerror',e=>errors.push(e.message))
   const nowIso=new Date(Date.now()+7*36e5).toISOString().slice(0,14)+'00'
   const freshTimes=Array.from({length:96},(_,k)=>new Date(Date.parse(nowIso+'Z')+(k-30)*36e5).toISOString().slice(0,16))
   const dryNowHeavyTomorrow={
    time:nowIso.slice(0,16),updated:nowIso.slice(0,19),fallback:false,old:false,
    temp:25,humidity:80,wind:6,rain:0,quarter:0,totals:[0,0,0],
    hours:freshTimes.slice(31,79).map((t,i)=>[t,i===24?60:0,i===24?95:5])
   }
   await p.route('**/*',r=>{
    const u=r.request().url()
    if(u.includes('/api/replay')||u.includes('/api/results')){
     apiCalls.push(u)
     return r.fulfill({status:503,json:{detail:'blocked'}})
    }
    if(u.includes('hanoi.geojson')){geoCalls.push(u);return r.continue()}
    if(u.includes('/api/weather'))return r.fulfill({json:dryNowHeavyTomorrow})
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith('https://api.open-meteo.com/')){
     omCalls.push(u)
     return r.fulfill({json:{
      current:{time:freshTimes[30],temperature_2m:25,relative_humidity_2m:80,wind_speed_10m:6,rain:0},
      minutely_15:{time:[freshTimes[30]],rain:[0]},
      hourly:{time:freshTimes,rain:freshTimes.map((_,i)=>i===54?60:0),precipitation_probability:freshTimes.map((_,i)=>i===54?95:5)}
     }})
    }
    if(u.startsWith('https://router.project-osrm.org/')){
     osrmCalls.push(u)
     return r.fulfill({json:{code:'Ok',routes:osrmRoutes}})
    }
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url)
   await p.waitForSelector('.rain-now strong')
   await p.waitForTimeout(400)
   // Verify 0 replay/results and 0 geojson online
   assert.deepEqual(apiCalls,[],'Expected 0 calls to replay/results on initial load')
   assert.deepEqual(geoCalls,[],'Expected 0 calls to hanoi.geojson when OSM tiles succeed')
   assert.equal(await p.locator('.zone-pin:visible').count(),0)
   assert.equal(await p.locator('#modebar:visible').count(),0)
   assert.equal(await p.locator('footer:visible').count(),0)
   // Verify nav labels & header
   const navText=await p.locator('nav button').allInnerTexts()
   assert.deepEqual(navText.map(s=>s.trim()),['Bản đồ','Tìm tuyến','Học thuật'])
   assert.equal(await p.getAttribute('#handle','aria-controls'),'weather')
   // Verify rain now vs 48h separation (0 now, 60mm tomorrow must show "Không mưa")
   const weatherText=await p.innerText('#weather')
   assert.match(weatherText,/Không mưa/)
   assert.doesNotMatch(weatherText,/Mưa đặc biệt to|Có tín hiệu mưa lớn/)
   assert.doesNotMatch(await p.locator('body').innerText(),/\bcm\b/i)
   await p.click('#handle')
   assert.match(await p.innerText('#weather'),/Dự báo \d+ giờ tới.*Dự báo mưa đáng kể/s)
   await p.click('#handle')
   // Verify pan does NOT auto-fetch Open-Meteo; button appears and triggers 1 request
   const omBefore=omCalls.length
   const rect=await p.locator('#map').boundingBox()
   for(let i=0;i<3;i++){
    await p.mouse.move(rect.x+200,rect.y+150)
    await p.mouse.down()
    await p.mouse.move(rect.x+80,rect.y+110,{steps:6})
    await p.mouse.up()
    await p.waitForTimeout(150)
   }
   assert.equal(omCalls.length,omBefore,'Panning map must not call Open-Meteo automatically')
   await p.waitForSelector('#checkAreaWeather:visible')
   await p.click('#checkAreaWeather')
   await p.waitForTimeout(300)
   assert.equal(omCalls.length,omBefore+1,'Clicking Xem mưa vùng này must trigger exactly 1 request')
   // Verify street search disambiguation for "quang trung" and "Đến đây"
   await p.fill('#street','quang trung')
   await p.press('#street','Enter')
   await p.waitForSelector('#streetList button')
   assert.equal(await p.locator('#streetList button').count(),3)
   await p.locator('#streetList button').first().click()
   await p.waitForSelector('#goHereBtn')
   await p.click('#goHereBtn')
   await p.waitForSelector('#planner:visible')
   assert.match(await p.inputValue('#destinationRoad'),/Quang Trung/)
   // Verify sticky #findRoute visible in 360x640 without scrolling and >= 52px
   const btnRect=await p.locator('#findRoute').boundingBox()
   const navRect=await p.locator('nav').boundingBox()
   assert(btnRect && btnRect.height>=52 && btnRect.y+btnRect.height<=navRect.y+2,'#findRoute must be >=52px and pinned above bottom nav on 360x640: '+JSON.stringify({btnRect,navRect}))
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
   // Verify switching Bản đồ -> Tìm tuyến -> Bản đồ + reload stays in Hiện tại
   await p.click('[data-tab=map]')
   assert.equal(await p.evaluate(()=>live),true)
   await p.reload()
   await p.waitForSelector('.rain-now strong')
   assert.equal(await p.evaluate(()=>live),true)
   assert.deepEqual(apiCalls,[])
   // Verify History layer preserves map viewport
   await p.evaluate(()=>map.setView([21.033,105.798],15,{animate:false}))
   const beforeCenter=await p.evaluate(()=>map.getCenter())
   await p.click('#pastLayer')
   await p.waitForSelector('#fitPast:visible')
   const afterCenter=await p.evaluate(()=>map.getCenter())
   assert(Math.hypot(beforeCenter.lat-afterCenter.lat,beforeCenter.lng-afterCenter.lng)<0.001,'History layer must preserve viewport')
   await p.click('#fitPast')
   await p.click('#pastLayer')
   // Verify Học thuật shows inline retry when replay returns 503, and bottom nav Bản đồ restores live=true
   await p.click('[data-tab=sim]')
   await p.waitForSelector('#simStatus:visible')
   await p.click('[data-tab=map]')
   await p.waitForSelector('#weather:visible')
   assert.equal(await p.evaluate(()=>live),true)
   // Verify normalized lookup: "xom" finds "Phố Xốm" (3 days recorded)
   await p.fill('#street','xom')
   await p.press('#street','Enter')
   await p.waitForSelector('.street-hist-line')
   assert.match(await p.innerText('.street-hist-line'),/3 ngày/)
   // Verify duplicate-street branch disambiguation: "nguyen trai" has 3 places
   await p.fill('#street','nguyen trai')
   await p.press('#street','Enter')
   await p.waitForSelector('#streetList button')
   assert.equal(await p.locator('#streetList button').count(),3)
   await p.locator('#streetList button').nth(0).click()
   await p.waitForFunction(()=>/Nguyễn Trãi/.test(document.querySelector('#weather h1')?.textContent||'')&&/ngày ghi nhận ngập/.test(document.querySelector('.street-hist-line')?.textContent||''))
   await p.fill('#street','nguyen trai')
   await p.press('#street','Enter')
   await p.waitForSelector('#streetList button')
   await p.locator('#streetList button').nth(1).click()
   await p.waitForFunction(()=>/vị trí khác cùng tên đường/.test(document.querySelector('.street-hist-line')?.textContent||''))
   // Verify axe-core on 360x640 Hiện tại and Tìm tuyến
   await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
   const axeLive=await p.evaluate(async()=>(await axe.run()).violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>[v.id,v.nodes.map(n=>n.target)]))
   assert.deepEqual(axeLive,[],'Axe serious/critical on live 360x640: '+JSON.stringify(axeLive))
   await p.click('[data-tab=routes]')
   const axeRoute=await p.evaluate(async()=>(await axe.run()).violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>[v.id,v.nodes.map(n=>n.target)]))
   assert.deepEqual(axeRoute,[],'Axe serious/critical on route 360x640: '+JSON.stringify(axeRoute))
   assert.deepEqual(errors,[])
   console.log('1. Fresh session, 360x640, lazy GeoJSON, pan button, search, Đến đây, history viewport, replay 503, axe OK')
   await p.close()
  }

  // 2. /?demo=1 from fresh session + exitStory when saved.replay === null
  {
   const p=await browser.newPage({viewport:{width:375,height:812}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('https://tile.openstreetmap.org/**',r=>r.fulfill({contentType:'image/png',body:png}))
   await p.goto(url+'/?demo=1')
   await p.waitForSelector('#chapter:text-matches("1/6")')
   await p.click('#pause')
   for(let i=1;i<6;i++)await p.click('#next')
   assert.match(await p.innerText('#chapter'),/6\/6/)
   await p.click('#exit')
   await p.waitForSelector('#weather:visible')
   assert.equal(await p.evaluate(()=>live),true)
   assert.equal(await p.evaluate(()=>replay),null)
   assert.deepEqual(errors,[])
   console.log('2. /?demo=1 and exitStory with saved.replay===null OK')
   await p.close()
  }

  // 3. OSRM survives /api/history 500 + independent history retry + 2 saved routes + blocked localStorage safety
  {
   const p=await browser.newPage({viewport:{width:390,height:844}})
   p.setDefaultTimeout(8000)
   const errors=[],osrmCalls=[]
   let histFail=true
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('**/*',r=>{
    const u=r.request().url()
    if(u.includes('/api/history?summary=true')){
     return histFail?r.fulfill({status:500,json:{detail:'err'}}):r.continue()
    }
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith('https://router.project-osrm.org/')){
     osrmCalls.push(u)
     return r.fulfill({json:{code:'Ok',routes:osrmRoutes}})
    }
    if(u.startsWith('https://api.open-meteo.com/'))return r.abort()
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url)
   await p.click('[data-tab=routes]')
   await p.fill('#origin','ta quang buu')
   await p.locator('#originList button').first().click()
   await p.fill('#destinationRoad','quang trung')
   await p.locator('#destinationRoadList button').first().click()
   // Save route #1
   await p.click('#saveRouteBtn')
   assert.equal(await p.locator('.saved-chip').count(),1)
   await p.click('#findRoute')
   await p.waitForSelector('#cityResults article')
   assert.equal(await p.locator('#cityResults article').count(),2)
   assert.match(await p.innerText('#routeHistoryStatus'),/Chưa kiểm tra được lịch sử/)
   const callsBeforeRetry=osrmCalls.length
   histFail=false
   await p.click('#routeHistoryStatus button')
   await p.waitForSelector('#cityResults .streetReport')
   assert.equal(osrmCalls.length,callsBeforeRetry,'Retrying history must NOT call OSRM again')
   // Save route #2 and #3 -> cap at 2
   await p.fill('#destinationRoad','bach mai')
   await p.locator('#destinationRoadList button').first().click()
   await p.click('#saveRouteBtn')
   await p.fill('#destinationRoad','cau giay')
   await p.locator('#destinationRoadList button').first().click()
   await p.click('#saveRouteBtn')
   assert.equal(await p.locator('.saved-chip').count(),2)
   // Reload and 1-tap restore
   await p.reload()
   await p.waitForSelector('.saved-chip')
   await p.locator('.saved-chip .saved-load').first().click()
   assert.match(await p.inputValue('#destinationRoad'),/Cầu Giấy/)
   await p.locator('.saved-chip .saved-del').first().click()
   assert.equal(await p.locator('.saved-chip').count(),1)
   assert.deepEqual(errors,[])
   // Verify non-blocking async history: OSRM renders immediately while history is delayed 800ms
   const pDelay=await browser.newPage({viewport:{width:390,height:844}})
   pDelay.setDefaultTimeout(8000)
   const delayErrors=[]
   pDelay.on('pageerror',e=>delayErrors.push(e.message))
   await pDelay.route('**/*',async r=>{
    const u=r.request().url()
    if(u.includes('/api/history?summary=true')){
     await new Promise(ok=>setTimeout(ok,800))
     return r.continue()
    }
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith('https://router.project-osrm.org/'))return r.fulfill({json:{code:'Ok',routes:osrmRoutes}})
    if(u.startsWith('https://api.open-meteo.com/'))return r.abort()
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await pDelay.goto(url)
   await pDelay.click('[data-tab=routes]')
   await pDelay.fill('#origin','ta quang buu')
   await pDelay.locator('#originList button').first().click()
   await pDelay.fill('#destinationRoad','quang trung')
   await pDelay.locator('#destinationRoadList button').first().click()
   await pDelay.click('#findRoute')
   await pDelay.waitForSelector('#cityResults article')
   assert.match(await pDelay.innerText('#routeHistoryStatus'),/Đang kiểm tra lịch sử/)
   await pDelay.waitForSelector('#cityResults .streetReport')
   assert.deepEqual(delayErrors,[])
   await pDelay.close()
   console.log('3. OSRM survives history 500, non-blocking delayed history, independent retry, 2 saved routes OK')
   await p.close()
  }

  // 4. Legacy browser compatibility (Safari < 17.4 / WebView old) + blocked localStorage
  {
   const p=await browser.newPage({viewport:{width:430,height:932}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.addInitScript(()=>{
    AbortSignal.any=undefined
    AbortSignal.timeout=undefined
    Array.prototype.findLastIndex=undefined
    Array.prototype.at=undefined
    Object.hasOwn=undefined
    try{Object.defineProperty(crypto,'randomUUID',{value:undefined,configurable:true})}catch{}
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')},configurable:true})
    Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('Blocked','SecurityError')},configurable:true})
   })
   const nowIso=new Date(Date.now()+7*36e5).toISOString().slice(0,14)+'00'
   const freshTimes=Array.from({length:96},(_,k)=>new Date(Date.parse(nowIso+'Z')+(k-30)*36e5).toISOString().slice(0,16))
   await p.route('**/*',r=>{
    const u=r.request().url()
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.abort()
    if(u.startsWith('https://api.open-meteo.com/')){
     return r.fulfill({json:{
      current:{time:freshTimes[30],temperature_2m:22,relative_humidity_2m:85,wind_speed_10m:4,rain:1},
      minutely_15:{time:[freshTimes[30]],rain:[0.5]},
      hourly:{time:freshTimes,rain:freshTimes.map((_,i)=>i===30?12:0),precipitation_probability:freshTimes.map(()=>40)}
     }})
    }
    if(u.startsWith('https://router.project-osrm.org/'))return r.fulfill({json:{code:'Ok',routes:osrmRoutes}})
    if(u.includes('/api/weather'))return r.fulfill({status:503,json:{}})
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url)
   await p.waitForSelector('.rain-now strong')
   // Offline tile error inside Bach Khoa should lazy-load GeoJSON once
   await p.waitForSelector('#roads[data-ready]')
   assert.match(await p.innerText('#weather'),/Mưa to/)
   await p.click('[data-tab=routes]')
   await p.fill('#origin','ta quang buu')
   await p.locator('#originList button').first().click()
   await p.fill('#destinationRoad','quang trung')
   await p.locator('#destinationRoadList button').first().click()
   await p.click('#findRoute')
   await p.waitForSelector('#cityResults article')
   await p.click('#saveRouteBtn')
   assert.match(await p.innerText('#routeStatus'),/chặn lưu cục bộ/)
   assert.deepEqual(errors,[])
   console.log('4. Legacy browser compat + blocked localStorage + lazy GeoJSON on tileerror OK')
   await p.close()
  }

  // 5. Public mode reportsEnabled=false hides report buttons in Academic
  {
   const p=await browser.newPage({viewport:{width:360,height:640}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
   await p.goto(url)
   await p.click('[data-tab=sim]')
   await p.waitForSelector('#simRetry',{state:'hidden'})
   await p.click('#openReplayMap')
   await p.waitForSelector('.zone-pin')
   await p.click('#handle')
   assert.equal(await p.locator('.zone .actions:visible').count(),0,'Report buttons must be hidden when reportsEnabled=false')
   // Verify Academic -> bottom nav Bản đồ restores live=true
   await p.click('[data-tab=map]')
   await p.waitForSelector('#weather:visible')
   assert.equal(await p.evaluate(()=>live),true)
   assert.doesNotMatch(await p.locator('body').innerText(),/\bcm\b/i)
   assert.deepEqual(errors,[])
   console.log('5. Public mode hides academic report buttons & bottom nav restores live OK')
   await p.close()
  }

  // 6. All target mobile viewports (360x640, 375x812, 390x844, 430x932 portrait & 640x360 landscape)
  for(const [w,h] of [[360,640],[375,812],[390,844],[430,932],[640,360]]){
   const p=await browser.newPage({viewport:{width:w,height:h}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('https://tile.openstreetmap.org/**',r=>r.fulfill({contentType:'image/png',body:png}))
   await p.goto(url)
   await p.waitForSelector('.rain-now strong')
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow live '+w+'x'+h)
   await p.click('[data-tab=routes]')
   await p.waitForSelector('#findRoute:visible')
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow routes '+w+'x'+h)
   const fBox=await p.locator('#findRoute').boundingBox()
   assert(fBox && fBox.height>=52 && fBox.y+fBox.height<=h+2,'#findRoute >=52px and visible at '+w+'x'+h+': '+JSON.stringify(fBox))
   assert.deepEqual(errors,[])
   await p.close()
  }
  console.log('6. All mobile viewports OK')

  // 7. U1: history slow/error does NOT block street weather; independent retry; race guard
  {
   const p=await browser.newPage({viewport:{width:360,height:640}})
   p.setDefaultTimeout(8000)
   const errors=[],omCalls=[]
   let histMode='slow'
   const nowIso=new Date(Date.now()+7*36e5).toISOString().slice(0,14)+'00'
   const freshTimes=Array.from({length:96},(_,k)=>new Date(Date.parse(nowIso+'Z')+(k-30)*36e5).toISOString().slice(0,16))
   const omBody={current:{time:freshTimes[30],temperature_2m:24,relative_humidity_2m:80,wind_speed_10m:5,rain:0},
    minutely_15:{time:[freshTimes[30]],rain:[0]},
    hourly:{time:freshTimes,rain:freshTimes.map(()=>0),precipitation_probability:freshTimes.map(()=>10)}}
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('**/*',async r=>{
    const u=r.request().url()
    if(u.includes('/api/history?summary=true')){
     if(histMode==='slow'){await new Promise(ok=>setTimeout(ok,900));return r.fulfill({status:500,json:{detail:'err'}})}
     return r.continue()
    }
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith('https://api.open-meteo.com/')){omCalls.push(u);return r.fulfill({json:omBody})}
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url)
   await p.waitForSelector('.rain-now strong')
   await p.fill('#street','minh khai')
   await p.press('#street','Enter')
   await p.waitForFunction(()=>/Minh Khai/.test(document.querySelector('#weather h1')?.textContent||'')&&/Mưa 15p/.test(document.querySelector('#weather')?.textContent||''))
   assert.equal(omCalls.length,1,'Weather must load immediately without waiting for slow history')
   await p.waitForSelector('#retryStreetHist')
   histMode='ok'
   await p.click('#retryStreetHist')
   await p.waitForFunction(()=>/5 ngày/.test(document.querySelector('.street-hist-line')?.textContent||''))
   assert.equal(omCalls.length,1,'Retrying street history must NOT call Open-Meteo again')
   const goBox=await p.locator('#goHereBtn').boundingBox()
   assert(goBox&&goBox.height>=52,'#goHereBtn must be >=52px: '+JSON.stringify(goBox))
   assert.deepEqual(errors,[])
   console.log('7. U1 non-blocking street weather & independent history retry OK')
   await p.close()
  }

  // 8. U2: stale cache filters past forecast hours; sudden 15m rain is NOT "Mưa nhỏ" or flood claim
  {
   const p=await browser.newPage({viewport:{width:360,height:640}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   const oldBase=new Date(Date.now()-10*36e5+7*36e5)
   const oldIso=oldBase.toISOString().slice(0,14)+'00'
   const oldTimes=Array.from({length:48},(_,k)=>new Date(Date.parse(oldIso+'Z')+(k+1)*36e5).toISOString().slice(0,16))
   const staleWeather={
    time:oldIso.slice(0,16),updated:oldIso.slice(0,19),fallback:true,old:true,
    temp:26,humidity:85,wind:4,rain:0,quarter:15,totals:[0,0,0],
    hours:oldTimes.map((t,i)=>[t,i===0?12:0,i===0?90:5])
   }
   await p.route('**/*',r=>{
    const u=r.request().url()
    if(u.includes('/api/weather'))return r.fulfill({json:staleWeather})
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url)
   await p.waitForSelector('.rain-next')
   const text=await p.innerText('#weather')
   assert.doesNotMatch(text,/Mưa nhỏ|Mưa rất to|ngập cục bộ|đọng nước cục bộ/,'Sudden 15m=15mm must not be Mưa nhỏ, inflated x4, or claim flooding: '+text)
   assert.match(text,/Có mưa gần đây \(15p: 15 mm · mô hình\)/)
   assert.doesNotMatch(text,new RegExp(oldTimes[0].slice(11,16)),'Must NOT show past forecast hour as upcoming')
   await p.click('#handle')
   assert.equal(await p.locator('#weather .hourly > div').count(),38,'Stale chart must show only future hours (~38), not past hours')
   assert.match(await p.innerText('#weather'),/Dự báo 38 giờ tới/)
   assert.deepEqual(errors,[])
   console.log('8. U2 stale forecast filter & 15m rain intensity OK')
   await p.close()
  }

  // 9. U3+U5+U6: duong.json 500 still routes with coordinates; in-place history preserves selection; swap A-B & Google Maps link; branch label kept
  {
   const p=await browser.newPage({viewport:{width:390,height:844}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   let blockDuong=false
   await p.route('**/*',async r=>{
    const u=r.request().url()
    if(blockDuong&&u.includes('/static/duong.json'))return r.fulfill({status:500})
    if(u.includes('/api/history?summary=true')){await new Promise(ok=>setTimeout(ok,700));return r.continue()}
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith('https://router.project-osrm.org/'))return r.fulfill({json:{code:'Ok',routes:osrmRoutes}})
    if(u.startsWith('https://api.open-meteo.com/'))return r.abort()
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url)
   await p.fill('#street','quang trung')
   await p.press('#street','Enter')
   await p.waitForSelector('#streetList button')
   assert.match(await p.locator('#streetList button').first().innerText(),/gần /)
   await p.locator('#streetList button').first().click()
   await p.waitForSelector('#goHereBtn')
   await p.click('#goHereBtn')
   await p.waitForSelector('#planner:visible')
   assert.match(await p.inputValue('#destinationRoad'),/Quang Trung · gần /)
   await p.fill('#origin','ta quang buu')
   await p.locator('#originList button').first().click()
   const origBefore=await p.inputValue('#origin'),destBefore=await p.inputValue('#destinationRoad')
   await p.click('#swapRoute')
   assert.equal(await p.inputValue('#origin'),destBefore)
   assert.equal(await p.inputValue('#destinationRoad'),origBefore)
   const gmapsHref=await p.getAttribute('#openGmaps','href')
   assert.match(gmapsHref,/google\.com\/maps\/dir\/\?api=1.*travelmode=two-wheeler/)
   await p.click('#findRoute')
   await p.waitForSelector('#cityResults article')
   await p.locator('#cityResults article').last().locator('.routeChoice').click()
   await p.waitForSelector('#cityResults .streetReport')
   assert.equal(await p.locator('#cityResults article').last().locator('.routeChoice').getAttribute('aria-pressed'),'true','In-place history update must preserve selected route')
   assert.deepEqual(errors,[])
   await p.close()
   // Also verify duong.json 500 does not block routing when picking points on map
   const p2=await browser.newPage({viewport:{width:360,height:640}})
   const errors2=[]
   p2.on('pageerror',e=>errors2.push(e.message))
   blockDuong=true
   await p2.route('**/*',r=>{
    const u=r.request().url()
    if(u.includes('/static/duong.json'))return r.fulfill({status:500})
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith('https://router.project-osrm.org/'))return r.fulfill({json:{code:'Ok',routes:osrmRoutes}})
    if(u.startsWith('https://api.open-meteo.com/'))return r.abort()
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p2.goto(url)
   await p2.click('[data-tab=routes]')
   await p2.click('#pickA')
   await p2.click('#map',{position:{x:90,y:90}})
   await p2.click('#pickB')
   await p2.click('#map',{position:{x:250,y:120}})
   await p2.click('#findRoute')
   await p2.waitForSelector('#cityResults article')
   assert.deepEqual(errors2,[])
   await p2.close()
   console.log('9. U3/U5/U6 branch labels, swap A-B, Google Maps link, in-place history, duong.json 500 OK')
  }

  // 10. U7: slow /api/settings does not block initial map + weather
  {
   const p=await browser.newPage({viewport:{width:360,height:640}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   let releaseSettings
   const nowIso=new Date(Date.now()+7*36e5).toISOString().slice(0,14)+'00'
   const freshTimes=Array.from({length:96},(_,k)=>new Date(Date.parse(nowIso+'Z')+(k-30)*36e5).toISOString().slice(0,16))
   await p.route('**/*',async r=>{
    const u=r.request().url()
    if(u.includes('/api/settings')){
     await new Promise(ok=>{releaseSettings=ok})
     return r.continue().catch(()=>{})
    }
    if(u.includes('/api/weather'))return r.fulfill({json:{
     time:freshTimes[30],updated:freshTimes[30]+':00',fallback:false,old:false,
     temp:25,humidity:80,wind:5,rain:0,quarter:0,totals:[0,0,0],
     hours:freshTimes.slice(31,79).map(t=>[t,0,10])
    }})
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url)
   await p.waitForSelector('.rain-now strong',{timeout:4000})
   if(releaseSettings)releaseSettings()
   await p.waitForFunction(()=>typeof cfg!=='undefined'&&!!cfg)
   assert.deepEqual(errors,[])
   console.log('10. U7 non-blocking /api/settings cold start OK')
   await p.close()
  }

  // 11. Group A: A/B labels, #routePrivacy >=14px, late duong.json race, single vs multi-branch pins
  {
   const p=await browser.newPage({viewport:{width:360,height:640}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   let releaseDuong,duongStarted=false
   const mixedRoute=mkRoute([105.81,20.99655],['Đường Nguyễn Trãi','Phố Bạch Mai'],9200,1500)
   await p.route('**/*',async r=>{
    const u=r.request().url()
    if(u.includes('/static/duong.json')){
     duongStarted=true
     await new Promise(ok=>{releaseDuong=ok})
     return r.continue().catch(()=>{})
    }
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith('https://router.project-osrm.org/'))return r.fulfill({json:{code:'Ok',routes:[mixedRoute]}})
    if(u.startsWith('https://api.open-meteo.com/'))return r.abort()
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url)
   await p.click('[data-tab=routes]')
   await p.waitForSelector('#routePrivacy')
   const labelCheck=await p.evaluate(()=>({
    a:getComputedStyle(document.querySelector('label[for="origin"]'),'::before').content,
    b:getComputedStyle(document.querySelector('label[for="destinationRoad"]'),'::before').content,
    privacySize:parseFloat(getComputedStyle(document.querySelector('#routePrivacy')).fontSize)
   }))
   assert.equal(labelCheck.a,'"A"','Origin label must be A')
   assert.equal(labelCheck.b,'"B"','Destination label must be B')
   assert(labelCheck.privacySize>=14,'#routePrivacy must be >=14px, got '+labelCheck.privacySize)
   await p.click('#pickA')
   await p.click('#map',{position:{x:90,y:90}})
   await p.click('#pickB')
   await p.click('#map',{position:{x:250,y:120}})
   await p.click('#findRoute')
   await p.waitForSelector('#cityResults .streetReport')
   assert.equal(duongStarted,true)
   assert.equal(await p.locator('.route-past-pin').count(),0,'Before duong.json resolves, no pin yet')
   assert.equal(await p.locator('#cityResults .streetReport').count(),2)
   releaseDuong()
   await p.waitForSelector('.route-past-pin')
   assert.equal(await p.locator('.route-past-pin').count(),1,'Only single-branch Bạch Mai gets pin; multi-branch Nguyễn Trãi must NOT')
   assert.deepEqual(errors,[])
   console.log('11. Group A A/B labels, privacy font, late duong.json & single-branch pin OK')
   await p.close()
  }

  // 12. Group A: P0 histError over histOtherBranch, CTA above fold on 360x640, dropdown Escape/map click, late GPS
  {
   const p=await browser.newPage({viewport:{width:360,height:640}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.addInitScript(()=>{
    window.__gpsCbs=[]
    Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
     getCurrentPosition(ok){window.__gpsCbs.push(()=>ok({coords:{latitude:21.03,longitude:105.79}}))}
    }})
   })
   const nowIso=new Date(Date.now()+7*36e5).toISOString().slice(0,14)+'00'
   const freshTimes=Array.from({length:96},(_,k)=>new Date(Date.parse(nowIso+'Z')+(k-30)*36e5).toISOString().slice(0,16))
   const omBody={current:{time:freshTimes[30],temperature_2m:24,relative_humidity_2m:80,wind_speed_10m:5,rain:0},
    minutely_15:{time:[freshTimes[30]],rain:[0]},
    hourly:{time:freshTimes,rain:freshTimes.map(()=>0),precipitation_probability:freshTimes.map(()=>10)}}
   await p.route('**/*',async r=>{
    const u=r.request().url()
    if(u.includes('/api/history?summary=true'))return r.fulfill({status:500,json:{detail:'err'}})
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith('https://api.open-meteo.com/'))return r.fulfill({json:omBody})
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url)
   await p.waitForSelector('.rain-now strong')
   // P0: Nguyễn Trãi branch 2 with history 500 must show error + retry button, NOT other-branch claim
   await p.fill('#street','nguyen trai')
   await p.press('#street','Enter')
   await p.waitForSelector('#streetList button')
   await p.locator('#streetList button').nth(1).click()
   await p.waitForSelector('#retryStreetHist')
   const histTxt=await p.innerText('.street-hist-line')
   assert.match(histTxt,/Chưa kiểm tra được lịch sử/)
   assert.doesNotMatch(histTxt,/vị trí khác cùng tên đường/)
   // #goHereBtn must be visible above bottom nav inside collapsed sheet on 360x640
   const goBox=await p.locator('#goHereBtn').boundingBox()
   const navBox=await p.locator('nav').boundingBox()
   assert(goBox&&goBox.height>=52&&goBox.y+goBox.height<=navBox.y+2,'#goHereBtn must stay visible above nav on 360x640: '+JSON.stringify({goBox,navBox}))
   // Clicking map closes open autocomplete dropdown (click visible map strip below #streetList)
   await p.fill('#street','quang trung')
   await p.waitForSelector('#streetList:visible button')
   const listBox=await p.locator('#streetList').boundingBox()
   const frameBox=await p.locator('#geo .frame').boundingBox()
   assert(listBox&&frameBox&&listBox.y+listBox.height<=frameBox.y+frameBox.height+1,'#streetList must fit inside .frame on 360x640: '+JSON.stringify({listBox,frameBox}))
   await p.click('#map',{position:{x:40,y:255}})
   await p.waitForTimeout(100)
   assert.equal(await p.locator('#streetList').isHidden(),true,'Map click must close #streetList')
   // Late GPS must NOT overwrite selected street
   await p.click('#locate')
   await p.waitForFunction(()=>window.__gpsCbs.length===1)
   await p.fill('#street','minh khai')
   await p.press('#street','Enter')
   await p.waitForFunction(()=>/Minh Khai/.test(document.querySelector('#weather h1')?.textContent||''))
   await p.evaluate(()=>window.__gpsCbs[0]())
   await p.waitForTimeout(200)
   assert.match(await p.innerText('#weather h1'),/Minh Khai/,'Late GPS must not overwrite chosen street')
   assert.deepEqual(errors,[])
   await p.close()
   // Escape while duong.json is still loading must NOT reopen #streetList
   const pEsc=await browser.newPage({viewport:{width:360,height:640}})
   const escErrs=[]
   pEsc.on('pageerror',e=>escErrs.push(e.message))
   await pEsc.route('**/*',async r=>{
    const u=r.request().url()
    if(u.includes('/static/duong.json')){await new Promise(ok=>setTimeout(ok,450));return r.continue().catch(()=>{})}
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await pEsc.goto(url)
   await pEsc.fill('#street','quang trung')
   await pEsc.press('#street','Enter')
   await pEsc.keyboard.press('Escape')
   await pEsc.waitForTimeout(650)
   assert.equal(await pEsc.locator('#streetList').isHidden(),true,'Escape during pending duong.json must keep #streetList hidden')
   assert.deepEqual(escErrs,[])
   await pEsc.close()
   console.log('12. Group A P0 histError, CTA fold, dropdown close/Escape & late GPS OK')
  }

  // 13. Group A: /?demo=1 with settings 500 + offline event; client clock skew +3m vs +10m
  {
   const p=await browser.newPage({viewport:{width:360,height:640}})
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('**/*',r=>{
    const u=r.request().url()
    if(u.includes('/api/settings'))return r.fulfill({status:500,json:{detail:'err'}})
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await p.goto(url+'/?demo=1')
   await p.waitForSelector('#msg-load')
   await p.evaluate(()=>window.dispatchEvent(new Event('offline')))
   await p.waitForTimeout(200)
   assert.deepEqual(errors,[],'/?demo=1 with settings 500 + offline must not throw Leaflet error')
   await p.close()

   const pSkew=await browser.newPage({viewport:{width:360,height:640}})
   const skewErrs=[]
   pSkew.on('pageerror',e=>skewErrs.push(e.message))
   let offsetMin=3
   await pSkew.route('**/*',r=>{
    const u=r.request().url()
    if(u.includes('/api/weather'))return r.fulfill({status:503,json:{}})
    if(u.startsWith('https://tile.openstreetmap.org/'))return r.fulfill({contentType:'image/png',body:png})
    if(u.startsWith('https://api.open-meteo.com/')){
     const src=new Date(Date.now()+7*36e5+offsetMin*6e4)
     const srcIso=src.toISOString().slice(0,16)
     const base=Date.parse(src.toISOString().slice(0,14)+'00Z')
     const tArr=Array.from({length:96},(_,k)=>new Date(base+(k-30)*36e5).toISOString().slice(0,16))
     return r.fulfill({json:{
      current:{time:srcIso,temperature_2m:24,relative_humidity_2m:80,wind_speed_10m:5,rain:0},
      minutely_15:{time:[srcIso],rain:[0]},
      hourly:{time:tArr,rain:tArr.map(()=>0),precipitation_probability:tArr.map(()=>10)}
     }})
    }
    if(u.startsWith(url))return r.continue()
    return r.abort()
   })
   await pSkew.goto(url)
   await pSkew.waitForSelector('.rain-now strong')
   assert.doesNotMatch(await pSkew.innerText('#weather'),/Dữ liệu cũ/,'+3 min clock skew must NOT be flagged old')
   offsetMin=10
   await pSkew.click('#handle')
   await pSkew.click('#retryWeather')
   await pSkew.waitForFunction(()=>/Dữ liệu cũ/.test(document.querySelector('#weather')?.textContent||''))
   assert.deepEqual(skewErrs,[])
   await pSkew.close()
   console.log('13. Group A /?demo=1 settings 500 + offline & client clock skew +3m/+10m OK')
  }
 }finally{await browser.close()}
})()
