const {chromium}=require('playwright-core')
const fs=require('node:fs')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-precise-memory-info']})
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 const errors=[],samples=[],calls=[]
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(r.url().includes('/api/'))calls.push(r.url().split('?')[0])})
 await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
 await p.waitForSelector('.dot',{timeout:5000})
 await p.waitForSelector('#roads[data-ready]')
 await p.click('#speed button:last-child')
 await p.locator('#minute').press('Home')
 const cdp=await p.context().newCDPSession(p)
 const sample=async()=>{
  await cdp.send('HeapProfiler.collectGarbage')
  const {usedSize}=await cdp.send('Runtime.getHeapUsage')
  const minute=await p.locator('#time').textContent()
  samples.push([Math.round((Date.now()-start)/1000),minute,+(usedSize/1048576).toFixed(3),await p.locator('*').count()])
  console.log(samples.at(-1),errors)
 }
 const start=Date.now()
 await sample()
 await p.evaluate(()=>{window.tasks=[];new PerformanceObserver(l=>window.tasks.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask'})})
 await p.click('#play')
 for(let i=0;i<10;i++){await p.waitForTimeout(30000);await sample()}
 await p.click('#play')
 const tasks=await p.evaluate(()=>window.tasks)
 const metrics={samples,calls,errors,tasks}
 fs.writeFileSync('work/stability.json',JSON.stringify(metrics,null,2))
 console.log(metrics);if(errors.length||tasks.some(t=>t>100)||!samples.at(-1)[1].includes('300')&&!samples.at(-1)[1].includes('301')&&!samples.at(-1)[1].includes('302'))process.exitCode=1
 }finally{await b.close()}
})()


