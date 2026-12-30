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
   assert.match(await p.innerText('#weather'),/Dự báo 48 giờ tới.*Dự báo mưa đáng kể/s)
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
   // Verify sticky #findRoute visible in 360x640 without scrolling
   const btnRect=await p.locator('#findRoute').boundingBox()
   const navRect=await p.locator('nav').boundingBox()
   assert(btnRect && btnRect.height>=44 && btnRect.y+btnRect.height<=navRect.y+2,'#findRoute must be pinned above bottom nav on 360x640: '+JSON.stringify({btnRect,navRect}))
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
   assert(fBox && fBox.height>=44 && fBox.y+fBox.height<=h+2,'#findRoute cut off at '+w+'x'+h+': '+JSON.stringify(fBox))
   assert.deepEqual(errors,[])
   await p.close()
  }
  console.log('6. All mobile viewports OK')
 }finally{await browser.close()}
})()
