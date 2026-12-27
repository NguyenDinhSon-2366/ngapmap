const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')

;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  for(const [width,height] of [[320,568],[375,812],[768,1024],[1440,900]]){
   const p=await b.newPage({viewport:{width,height}})
   p.setDefaultTimeout(4500)
   await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.on('request',r=>assert(['127.0.0.1','tile.openstreetmap.org'].includes(new URL(r.url()).hostname)))
   await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
   await p.waitForSelector('.dot')
   await p.selectOption('#mode','simulation')
   await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
   if(width===320)await p.route('**/study.json',r=>r.fulfill({status:503}),{times:1})
   await p.click('#study summary')
   if(width===320)await p.click('#studyRetry')
   await p.waitForSelector('#study td')
   const data=require('../static/study.json')
   const check=async sc=>{
    const fmt=x=>(100*x).toLocaleString('vi-VN',{maximumFractionDigits:2})+'%'
    const tables=p.locator('#study table')
    assert.equal(await tables.count(),2)
    assert.equal(await tables.first().locator('td').nth(1).textContent(),fmt(data[sc].b2[0][0]))
    assert.equal(await tables.last().locator('td').nth(2).textContent(),fmt(data[sc].rq3[0][4]))
    assert.equal(await tables.last().locator('td').nth(1).textContent(),fmt(data[sc].rq3[0][0]))
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
   await check(1)
   await p.locator('#sim').evaluate(n=>n.scrollTop=n.scrollHeight)
   await p.screenshot({path:'docs/screenshots/'+width+'-study.png'})
   const issues=await p.evaluate(async()=>(await axe.run()).violations.map(v=>v.id))
   assert.deepEqual(issues,[])
   await p.selectOption('#scenario','6')
   await p.waitForSelector('#geo[aria-busy=false]',{state:'attached'})
   await check(6)
   assert.deepEqual(errors,[])
   console.log(width,'B2/RQ3, offline resources, switch, axe OK')
   await p.close()
  }
 }finally{await b.close()}
})()
