const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const url=process.env.NGAP_URL||'http://127.0.0.1:8000'
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 const failures=[]
 try{
  for(const [width,height] of [[320,568],[667,375],[844,390]]){
   const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'})
   p.setDefaultTimeout(4000)
   await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
   p.on('pageerror',e=>failures.push([width,e.message]))
   const check=async selectors=>{
    const issues=await p.evaluate(selectors=>{
     const bad=[]
     if(document.documentElement.scrollWidth>innerWidth)bad.push('overflow')
     for(const s of selectors.split(' ')){
      const nodes=document.querySelectorAll(s)
      if(!nodes.length)bad.push('missing '+s)
      for(const n of nodes){
       const r=n.getBoundingClientRect()
       const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
       if(r.x<-.5||r.y<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||!n.contains(hit))
        bad.push([s,n.title||n.id,Math.round(r.top),Math.round(r.bottom),hit?.id||hit?.tagName])
      }
     }
     return bad
    },selectors)
    if(issues.length)failures.push([width,height,issues])
    return !issues.length
   }
   await p.goto(url)
   await p.waitForSelector('.dot')
   await p.evaluate(()=>document.fonts.ready)
   assert.equal(await p.locator('.pin').count(),6)
   if(await check('.leaflet-marker-icon:not(.record) #home #plus #minus #title #suggest #handle #play #minute [data-tab] #demo')){
    await p.click('#plus')
    await p.click('#home')
    await p.locator('.leaflet-marker-icon').first().click()
    await p.waitForSelector('#sources[open]');await p.click('#close');await p.click('#handle')
    await check('#handle [data-tab]')
    await p.click('#handle')
    await p.click('[data-tab=routes]')
    await check('#title #minute [data-tab]')
    await p.click('[data-tab=sim]')
    await check('#event #seed #minute [data-tab]')
    await p.click('#demo')
    await p.waitForSelector('#chapter:text-matches("1/6")')
    await p.click('#pause')
    for(let i=1;i<=6;i++){
     if(i>1)await p.click('#next')
     await check('#chapter #storyText #pause #next #exit')
    }
    await p.click('#exit')
    assert(await p.isVisible('#sim'))
   }
   await p.close()
  }
  assert.deepEqual(failures,[])
  console.log('Compact map, zoom, panel, tabs and demo OK')
 }finally{await b.close()}
})()
