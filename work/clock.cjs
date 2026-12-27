const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage()
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
 await p.waitForSelector('.dot')
 await p.click('#reset')
 await p.evaluate(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>{window.requestAnimationFrame=raf;return raf(t=>fn(t-200))}
  document.querySelector('#play').click()
 })
 await p.waitForTimeout(600);console.log(await p.evaluate(()=>[clock,playing,data?.minute]),errors)
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})()


