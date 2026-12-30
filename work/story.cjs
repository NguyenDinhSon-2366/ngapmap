const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:375,height:812}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
 await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8045')
 await p.waitForSelector('#weather h1')
 await p.click('#demo')
 await p.waitForSelector('#chapter:text-matches("1/6")',{timeout:6000})
 await p.click('#pause')
 for(let i=1;i<6;i++){
   await p.click('#next')
   await p.waitForSelector('#chapter:text-matches("'+(i+1)+'/6")',{timeout:4000})
 }
 assert.match(await p.locator('#chapter').textContent(),/6\/6/)
 await p.click('#exit')
 await p.waitForSelector('#weather:visible')
 assert.deepEqual(errors,[])
 console.log('Story 1..6 and clean exit to live OK')
 }finally{await b.close()}
})()
