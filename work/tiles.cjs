const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const url=process.env.NGAP_URL||'http://127.0.0.1:8000'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  for(const online of [true,false]){
   const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(8000)
   let asked=0
   await p.route('https://tile.openstreetmap.org/**',r=>{asked++;return online?r.fulfill({contentType:'image/png',body:png}):r.abort()})
   await p.goto(url)
   await p.waitForSelector('#roads[data-ready]')
   await p.waitForTimeout(500)
   assert(asked>0)
   assert.equal(await p.locator('.leaflet-tile-loaded').count()>0,online)
   assert(await p.isVisible('#roads'))
   assert.equal(await p.locator('#msg-area').count(),0)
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
   await p.click('#home')
   assert.equal(await p.locator('#msg-area').count(),0)
   assert.deepEqual(errors,[])
   await p.close()
  }
  console.log('Hanoi tiles online and offline fallback OK')
 }finally{await b.close()}
})()
