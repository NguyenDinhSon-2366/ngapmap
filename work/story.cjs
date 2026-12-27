const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:375,height:812}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
 await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
 await p.waitForSelector('.pin')
 await p.click('#demo')
 await p.waitForSelector('#chapter:text-matches("1/6")',{timeout:4000})
 const start=Date.now()
 for(let i=1;i<=6;i++){
   await p.waitForSelector('#chapter:text-matches("'+i+'/6")',{timeout:18500})
   console.log(+((Date.now()-start)/1000).toFixed(1),await p.locator('#chapter').textContent(),await p.locator('#storyText').textContent())
   await p.screenshot({path:'work/chapter'+i+'.png'})
 }
 await p.waitForSelector('#pause[aria-label="Phát lại demo"]',{timeout:18500})
 console.log('duration ms',Date.now()-start)
 await p.click('#exit')
 await p.waitForSelector('#suggest')
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})()

