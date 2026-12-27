// Đối chiếu toàn bộ nhật ký với những phút mẫu và thử từng tab ở 60x.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 const report=[]
 try{
 for(const [width,height] of [[375,812],[768,1024],[1440,900]]){
  const p=await b.newPage({viewport:{width,height}})
  const errors=[]
  const calls=[]
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('request',r=>{if(r.url().includes('/api/'))calls.push(r.url().split('?')[0])})
  await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
  await p.waitForSelector('.dot')
  await p.evaluate(()=>{
   if(!PerformanceObserver.supportedEntryTypes.includes('longtask'))throw Error('Không hỗ trợ longtask')
   window.tasks=[]
   new PerformanceObserver(l=>window.tasks.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask'})
  })
  const minutes=[]
  await p.click('#speed button:last-child')
  await p.click('#play')
  for(const t of ['map','routes','sim']){
   await p.click('[data-tab='+t+']')
   await p.waitForTimeout(3200)
   minutes.push(await p.locator('#time').textContent())
  }
  await p.click('#play')
  const tasks=await p.evaluate(()=>window.tasks)
  const player={width,height,minutes,tasks,errors,calls}
  console.log(player)
  report.push(player)
  assert(tasks.every(ms=>ms<=100))
  assert.equal(calls.length,3)
  assert.equal(new Set(minutes).size,3)
  assert.deepEqual(errors,[])
  await p.close()
 }
 fs.writeFileSync('docs/60x.json',JSON.stringify(report,null,2))
 }finally{await b.close()}
})()
