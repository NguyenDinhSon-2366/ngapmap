const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 for(const [width,height] of [[375,812],[768,1024],[1440,900]]){
  const p=await b.newPage({viewport:{width,height}})
  await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
  await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8045')
  await p.waitForSelector('#weather h1')
  const press=k=>p.keyboard.press(k)
  async function go(selector){
   for(let i=0;i<50;i++){
    await press('Tab')
    const here=await p.evaluate(selector=>document.activeElement.matches(selector),selector)
    if(here){
     const focus=await p.evaluate(()=>getComputedStyle(document.activeElement).outlineWidth)
     assert(parseFloat(focus)>=2,'Focus outline missing on '+selector)
     return
    }
   }
   throw Error('No focus '+selector)
  }
  await go('button[data-tab=routes]');await press('Enter')
  await go('#findRoute')
  await go('#demo');await press('Enter')
  await p.waitForSelector('#pause:focus',{timeout:4500})
  await press('Space');await go('#next');await press('Enter')
  await press('Escape')
  assert(await p.locator('#demo').evaluate(n=>n.matches(':focus')))
  console.log('Keyboard and visible focus',width,'OK')
  await p.close()
 }
 }finally{await b.close()}
})()
