const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const url=process.env.NGAP_URL||'http://127.0.0.1:8045'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  for(const online of [true,false]){
   const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[],geoCalls=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(8000)
   let asked=0
   await p.route('**/static/hanoi.geojson',r=>{geoCalls.push(r.request().url());return r.continue()})
   await p.route('https://tile.openstreetmap.org/**',r=>{asked++;return online?r.fulfill({contentType:'image/png',body:png}):r.abort()})
   await p.route('**/api/weather',r=>r.fulfill({status:503,json:{}}))
   await p.route('https://api.open-meteo.com/**',r=>r.abort())
   await p.goto(url)
   await p.waitForSelector('.leaflet-tile-pane',{state:'attached'})
   await p.waitForTimeout(500)
   assert(asked>0)
   if(online){
    assert.equal(await p.locator('.leaflet-tile-loaded').count()>0,true)
    assert.equal(geoCalls.length,0,'Online OSM should NOT fetch hanoi.geojson')
   }else{
    await p.waitForSelector('#roads[data-ready]')
    assert.equal(geoCalls.length,1,'Offline tileerror should lazy-load hanoi.geojson once')
    assert.equal(await p.locator('.leaflet-tile-loaded').count(),0)
    assert.equal(await p.isVisible('#roads'),true)
   }
   assert.equal(await p.locator('#msg-area').count(),0)
   // In Hiện tại mode, academic zone pins and HBT .record pins stay hidden
   assert.equal(await p.locator('.leaflet-marker-icon.record:visible').count(),0)
   // Switch to Academic replay map to verify HBT records and zone area message
   await p.click('[data-tab=sim]')
   await p.click('#openReplayMap')
   await p.waitForSelector('.zone-pin:visible')
   assert.equal(await p.locator('.leaflet-marker-icon.record').count(),9)
   const box=await p.locator('.leaflet-marker-icon.record').first().boundingBox()
   assert(box.width>=44&&box.height>=44)
   await p.locator('.leaflet-marker-icon[title^="Trần Khát Chân"]').press('Enter')
   await p.waitForSelector('#sourceContent a')
   assert.match(await p.textContent('#sourceContent'),/Từng ghi nhận ngập.*13\/8\/2024.*không có độ sâu/)
   await p.click('#close')
   await p.evaluate(()=>map.setView([21.03,105.78],14))
   assert.match(await p.textContent('#msg-area'),/chưa có điểm theo dõi/)
   await p.evaluate(()=>map.setView([21,105.8],10))
   assert.equal(await p.locator('.leaflet-marker-icon.record:visible').count(),0)
   assert(await p.evaluate(()=>markers.every(m=>parseFloat(m.target.style.marginLeft)===-22)))
   await p.click('#backLive')
   await p.click('#home')
   assert.equal(await p.locator('#msg-area').count(),0)
   if(online){
    await p.evaluate(()=>{
     window.fixes=[]
     navigator.geolocation.getCurrentPosition=(ok,fail)=>fixes.push({ok,fail})
    })
    await p.click('#locate')
    await p.evaluate(()=>fixes[0].fail({code:3}))
    assert.match(await p.innerText('#msg-gps'),/hết thời gian/)
    assert.match(await p.innerText('#msg-gps'),/Chọn trên bản đồ/)
    await p.click('#msg-gps button:text-is("Thử lại")')
    assert.equal(await p.evaluate(()=>fixes.length),2)
    await p.evaluate(()=>fixes[1].ok({coords:{latitude:21.03,longitude:105.79}}))
    assert.equal(await p.locator('#msg-gps').count(),0)
    assert(await p.evaluate(()=>map.hasLayer(locationPin)&&map.getCenter().distanceTo(locationPin.getLatLng())<5))
    await p.click('#locate')
    await p.evaluate(()=>fixes[2].ok({coords:{latitude:16,longitude:108}}))
    assert.match(await p.innerText('#msg-gps'),/ngoài.*Hà Nội/)
    await p.click('#locate')
    await p.click('#locate')
    await p.evaluate(()=>{
     fixes[4].ok({coords:{latitude:21.005,longitude:105.845}})
     fixes[3].fail({code:1})
    })
    assert.equal(await p.locator('#msg-gps').count(),0)
    await p.click('#locate')
    await p.evaluate(()=>fixes[5].fail({code:1}))
    assert.match(await p.innerText('#msg-gps'),/quyền truy cập/)
    await p.click('#msg-gps button:text-is("Đóng")')
    assert.equal(await p.locator('#msg-gps').count(),0)
   }
   assert.deepEqual(errors,[])
   await p.close()
  }
  console.log('Hanoi tiles online (lazy 0) and offline fallback OK')
 }finally{await b.close()}
})()
