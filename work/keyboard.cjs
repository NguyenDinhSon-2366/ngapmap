const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 for(const [width,height] of [[375,812],[768,1024],[1440,900]]){
  const p=await b.newPage({viewport:{width,height}})
  await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
  await p.waitForSelector('.pin')
  const press=k=>p.keyboard.press(k)
  async function go(selector){
   for(let i=0;i<50;i++){
    await press('Tab')
    const here=await p.evaluate(selector=>document.activeElement.matches(selector),selector)
    if(here){
     const focus=await p.evaluate(()=>getComputedStyle(document.activeElement).outlineWidth)
     assert(parseFloat(focus)>=2)
     return
    }
   }
   throw Error('No focus '+selector)
  }
  await go('button[data-tab=routes]');await press('Enter')
  if(width<921){await go('#handle');await press('Space')}
  await go('#route1');await press('Enter')
  assert.equal(await p.locator('#route1').getAttribute('aria-pressed'),'true')
  await go('#reset');await press('Enter')
  await go('#minute');await press('ArrowRight')
  assert.equal(await p.locator('#time').textContent(),'Phút 1')
  await go('#demo');await press('Enter')
  await p.waitForSelector('#pause:focus',{timeout:3500})
  await press('Space');await go('#next');await press('Enter')
  await press('Escape')
  assert(await p.locator('#demo').evaluate(n=>n.matches(':focus')))
  console.log('Keyboard and visible focus',width,'OK')
  await p.close()
 }
 }finally{await b.close()}
})()
