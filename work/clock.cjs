const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage()
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
 await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8045')
 await p.click('[data-tab=sim]')
 await p.click('#openReplayMap')
 await p.waitForSelector('.dot:visible')
 await p.waitForFunction(()=>typeof replay!=='undefined'&&replay!==null)
 await p.click('#reset')
 await p.evaluate(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>{window.requestAnimationFrame=raf;return raf(t=>fn(t-200))}
  document.querySelector('#play').click()
 })
 await p.waitForTimeout(600)
 console.log('clock:',await p.evaluate(()=>[clock,playing,data?.minute]),errors)
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})()
