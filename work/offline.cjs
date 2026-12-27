const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:375,height:812}})
 const errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 await p.route('**/map.svg',r=>r.fulfill({contentType:'image/svg+xml',body:''}))
 await p.goto('http://127.0.0.1:8000')
 await p.waitForSelector('.pin')
 await p.click('[data-tab=routes]')
 await p.waitForSelector('path.leaflet-interactive')
 assert.equal(await p.locator('path.leaflet-interactive').count(),6)
 assert.equal(await p.locator('.pin').count(),3)
 assert.equal(await p.locator('.leaflet-image-layer').evaluate(i=>i.naturalWidth),0)
 assert.deepEqual(errors,[])
 console.log('background unavailable: three pins and three paths with outlines')
 }finally{await b.close()}
})()
