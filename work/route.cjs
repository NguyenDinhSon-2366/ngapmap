const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const url=process.env.NGAP_URL||'http://127.0.0.1:8045'
const baseHour=Math.floor(Date.now()/36e5)*36e5
const hour=i=>new Date(baseHour+7*36e5+(i-30)*36e5).toISOString().slice(0,16)
const viHour=s=>s.slice(11,16)+' '+s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4)
const times=Array.from({length:96},(_,i)=>hour(i))
const weather={current:{time:hour(30),temperature_2m:27,relative_humidity_2m:80,wind_speed_10m:5,rain:1.2},
 minutely_15:{time:[hour(30)],rain:[0.3]},hourly:{time:times,rain:times.map((_,i)=>i===32?2:0),precipitation_probability:times.map(()=>50)}}
const a=[105.848,21.00324],b=[105.76305,20.96106]
const route=(via,names,distance,duration)=>({distance,duration,geometry:{type:'LineString',coordinates:[a,via,b]},
 legs:[{steps:names.map(name=>({name}))}]})
const routes=[route([105.81,20.99655],['','Đường Nguyễn Trãi','Phố Nguyễn Trãi','Quang Trung'],10400,1680),
 route([105.797,21.013],['Ngõ Minh Khai','Minh Khai kéo dài','Nguyễn Công Trứ'],9700,1440)]
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  for(const [width,height] of [[1440,900],[360,640],[667,375]]){
   const p=await browser.newPage({viewport:{width,height},permissions:['geolocation'],geolocation:{longitude:a[0],latitude:a[1]}})
   p.setDefaultTimeout(6000)
   const errors=[],calls=[],forecasts=[]
   let scenario='ok',release
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('**/*',async r=>{
    const u=new URL(r.request().url())
    if(u.origin===new URL(url).origin)return r.continue()
    if(u.hostname==='api.open-meteo.com'){
     forecasts.push([+u.searchParams.get('longitude'),+u.searchParams.get('latitude')])
     return scenario==='weather'?r.abort():r.fulfill({json:weather})
    }
    if(u.hostname!=='router.project-osrm.org')return r.abort()
    calls.push(u.href)
    if(scenario==='network')return r.abort()
    if(scenario==='http')return r.fulfill({status:503})
    if(scenario==='none')return r.fulfill({status:400,json:{code:'NoRoute'}})
    if(scenario==='bad')return r.fulfill({json:{code:'Ok',routes:[{...routes[0],duration:-10}]}})
    if(scenario==='coords')return r.fulfill({json:{code:'Ok',routes:[route([999,0],[],10,1)]}})
    if(scenario==='late'){
     await new Promise(done=>{release=done})
     return r.fulfill({json:{code:'Ok',routes}}).catch(()=>{})
    }
    return r.fulfill({json:{code:'Ok',routes:scenario==='one'?routes.slice(1):routes}})
   })
   await p.goto(url)
   const click=s=>p.click(s)
   const find=()=>click('#findRoute')
   const cards=p.locator('#cityResults article')
   const status=p.locator('#routeStatus')
   await click('[data-tab=routes]')
   // Opens directly to Toàn Hà Nội!
   assert.equal(await p.isVisible('#planner'),true)
   await p.fill('#origin','ta quang buu')
   await p.press('#origin','ArrowDown')
   await p.locator('#originList button').first().press('Enter')
   await p.fill('#destinationRoad','quang trung')
   await find()
   assert.match(await status.innerText(),/trùng tên/)
   assert.equal(await p.locator('#destinationRoadList button').count(),3)
   assert.deepEqual([calls.length,forecasts.length],[0,0])
   await p.locator('#destinationRoadList button').first().click()
   await find()
   await cards.first().waitFor()
   await cards.first().locator('.streetReport').first().waitFor()
   assert.equal(calls[0],'https://router.project-osrm.org/route/v1/driving/'+a+';'+b+'?alternatives=true&steps=true&overview=full&geometries=geojson')
   assert.deepEqual(forecasts,[b])
   assert.equal(await cards.count(),2)
   assert.match(await cards.first().innerText(),/10,4 km · 28 phút/)
   assert.equal(await cards.first().locator('.streetReport').count(),2)
   assert.match(await cards.first().innerText(),/Nguyễn Trãi · 2 ngày ghi nhận, gần nhất 07\/10\/2025/)
   assert.match(await cards.first().innerText(),/có thể là đường cùng tên ở nơi khác/)
   assert.match(await cards.last().innerText(),/Chưa có ghi nhận ngập.*Không có dữ liệu/)
   await p.waitForSelector('#routeWeather strong')
   assert.match(await p.innerText('#routeWeather'),new RegExp('1,2 mm.*'+viHour(hour(32)).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'s'))
   const checkMap=async()=>{
    assert.equal(await p.locator('.city-end:visible').count(),2)
    assert.equal(await p.locator('#map path[stroke-dasharray]').count(),1)
    assert(await p.evaluate(()=>{
     const rect=document.querySelector('#map').getBoundingClientRect()
     return document.documentElement.scrollWidth<=innerWidth&&
      [...document.querySelectorAll('#planner,#panel')].every(n=>n.scrollWidth<=n.clientWidth)&&
      [...document.querySelectorAll('.city-end,#map path')].every(n=>{
       const r=n.getBoundingClientRect()
       return r.x>=rect.x-1&&r.y>=rect.y-1&&r.right<=rect.right+1&&r.bottom<=rect.bottom+1
      })
    }))
   }
   await checkMap()
   await cards.first().locator('.streetReport').first().click()
   await p.waitForSelector('#archive input')
   assert.equal(await p.inputValue('#archive input'),'Nguyễn Trãi')
   await p.keyboard.press('Escape')
   await cards.last().locator('.routeChoice').press('Enter')
   await checkMap()
   assert.equal(await p.locator('#map path').last().getAttribute('stroke'),'#0a5f99')
   await click('#demo')
   await click('#pause')
   assert.equal(await p.locator('.city-end').count(),0)
   assert(!await p.isVisible('#planner'))
   await click('#exit')
   await checkMap()
   assert.equal(await cards.last().locator('.routeChoice').getAttribute('aria-pressed'),'true')
   assert.equal(calls.length,1)
   await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
   const issues=await p.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))
   assert.deepEqual(issues,[])
   assert(await p.evaluate(()=>[...document.querySelectorAll('#planner button,#planner input')].filter(n=>n.offsetParent!==null).every(n=>n.offsetWidth>=44&&n.offsetHeight>=44)))
   if(width===1440){
    for(const [test,reason] of [['network',/Lỗi mạng/],['http',/OSRM/],['none',/Không tìm thấy tuyến/],['bad',/không hợp lệ/],['coords',/không hợp lệ/]]){
     scenario=test
     await find()
     await p.waitForFunction(()=>{const b=document.querySelector('#findRoute');return b&&!b.disabled&&b.textContent.includes('Thử lại')})
     assert.match(await status.innerText(),reason)
     assert.match(await p.inputValue('#destinationRoad'),/Quang Trung/)
    }
    scenario='late'
    const n=calls.length
    await p.locator('#findRoute').dblclick()
    await p.waitForSelector('#findRoute:disabled')
    assert.equal(calls.length,n+1)
    await p.fill('#destinationRoad','le duc tho')
    scenario='one'
    await find()
    await cards.first().waitFor()
    release()
    await p.waitForSelector('#routeWeather strong')
    assert.equal(await cards.count(),1)
    assert.match(await cards.innerText(),/9,7 km/)
    scenario='late'
    await find()
    await p.waitForFunction(()=>/10 giây/.test(document.querySelector('#routeStatus')?.textContent||''),null,{timeout:12000})
    release()
    assert(await p.isEnabled('#findRoute'))
    scenario='weather'
    await find()
    await p.waitForSelector('#routeWeather button')
    assert.match(await p.innerText('#routeWeather'),/Chưa lấy được thời tiết/)
    assert.equal(await cards.count(),2)
    const previous=calls.length
    scenario='ok'
    await click('#routeWeather button')
    await p.waitForSelector('#routeWeather strong')
    assert.equal(calls.length,previous)
    assert.equal(await cards.count(),2)
    await click('#useGPS')
    await p.waitForFunction(()=>/Đã chọn A/.test(document.querySelector('#routeStatus')?.textContent||''))
    await p.fill('#destinationRoad','ta quang buu')
    await find()
    assert.match(await status.innerText(),/trùng nhau/)
    await click('#pickB')
    await p.click('#map',{position:{x:120,y:180}})
    assert.match(await status.innerText(),/Đã chọn B/)
    await click('#pickA')
    await p.press('#map','Enter')
    assert.match(await status.innerText(),/Đã chọn A/)
   }
   assert.deepEqual(errors,[])
   console.log(width,'route OK')
   await p.close()
  }
 }finally{await browser.close()}
})()
