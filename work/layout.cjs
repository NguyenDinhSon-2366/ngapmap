const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 for(const [width,height] of [[360,640],[375,812],[768,1024],[1440,900],[320,568],[667,375],[844,390],[1366,768]]){
  const p=await b.newPage({viewport:{width,height}})
  p.setDefaultTimeout(4500)
  await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
  await p.route('**/api/weather',r=>r.fulfill({status:503,json:{}}))
  await p.route('https://api.open-meteo.com/**',r=>r.abort())
  await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8045')
  await p.waitForSelector('#weather h1')
  const issues=[]
  const seen=new Set()
  async function inspect(){
   await p.waitForTimeout(200)
   for(const node of await p.locator('button:visible:not(:disabled),summary:visible,select:visible,input:visible').all()){
    await node.scrollIntoViewIfNeeded()
    const report=await node.evaluate(n=>{
      const r=n.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2
      return {id:n.id||n.textContent, size:[Math.round(r.width),Math.round(r.height)], visible:n.contains(document.elementFromPoint(x,y))}
    })
    if(!report.visible||report.size.some(n=>n<44))issues.push(report)
    seen.add(report.id)
   }
  }
  await inspect()
  if(width<921){await p.locator('#handle').press('Enter');await inspect();await p.locator('#handle').press('Space')}
  await p.locator('[data-tab=routes]').press('Enter')
  await inspect()
  await p.locator('[data-tab=sim]').press('Enter')
  await inspect()
  await p.locator('#demo').press('Enter')
  await p.waitForSelector('#pause:focus',{timeout:4500})
  await p.locator('#pause').press('Space')
  await inspect()
  await p.keyboard.press('Escape')
  assert(await p.isVisible('#sim'))
  console.log(width+'x'+height,seen.size,'controls',issues)
  if(issues.length)process.exitCode=1
  await p.close()
 }
 }finally{await b.close()}
})()
