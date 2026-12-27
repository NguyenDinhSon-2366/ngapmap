const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:375,height:812}})
 const errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
 await p.route('**/static/hanoi.geojson',r=>r.abort())
 await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
 await p.waitForSelector('#msg-base:text-matches("Thiếu nền bản đồ")')
 await p.click('[data-tab=routes]')
 const paths=p.locator('#map .leaflet-overlay-pane path:visible')
 await paths.first().waitFor()
 assert.equal(await paths.count(),4)
 assert.equal(await paths.and(p.locator('[stroke="white"]')).count(),2)
 assert.equal(await p.locator('#map .dot:visible').count(),6)
 assert.equal(await p.locator('#roads[data-ready],.leaflet-tile-loaded').count(),0)
 assert.deepEqual(errors,[])
 console.log('background unavailable: six pins and two paths with outlines')
 }finally{await b.close()}
})()
