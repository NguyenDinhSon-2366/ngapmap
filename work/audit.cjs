const {chromium}=require('playwright-core')
const fs=require('node:fs')
const out=process.argv[2]||'docs/screenshots'
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 const results=[]
 try{
 for(const [width,height] of [[375,812],[768,1024],[1440,900],[320,568],[667,375],[844,390],[1366,768]]){
  const p=await b.newPage({viewport:{width,height}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await p.addInitScript(()=>{
   const watch=()=>{
    const im=document.querySelector('.leaflet-image-layer')
    if(im?.naturalWidth&&document.querySelectorAll('.pin').length===3&&document.querySelectorAll('.zone').length===3){
     requestAnimationFrame(()=>window.readyAt=Math.ceil(performance.now()))
    }else requestAnimationFrame(watch)
   }
   requestAnimationFrame(watch)
  })
  await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
  await p.waitForFunction(()=>window.readyAt,{},{timeout:5000})
  console.log(width,'ready',await p.evaluate(()=>window.readyAt))
  await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
  for(const t of ['map','routes','sim','map-open','routes-open','story']){
   if(t.endsWith('open')&&width>920)continue
   if(t==='story'){await p.click('#demo');await p.waitForSelector('#chapter:text-matches("1/6")');await p.click('#pause')}
   else{
    await p.click('[data-tab="'+t.split('-')[0]+'"]')
    if(t.endsWith('open'))await p.click('#handle')
   }
   await p.evaluate(()=>document.fonts.ready)
   await p.waitForTimeout(250)
   await p.screenshot({path:out+'/'+width+'-'+t+'.png'})
   const info=await p.evaluate(async()=>{
    const issues=[]
    for(const n of document.querySelectorAll('button,select,input,summary,[role=button]')){
     const r=n.getBoundingClientRect()
     if(!r.width||!r.height)continue
     if(r.width<43.99||r.height<43.99||r.x<0||r.right>innerWidth||n.scrollWidth>n.clientWidth+1&&n.tagName==='BUTTON')issues.push([n.id||n.textContent,r.width,r.height])
    }
    const axe=await window.axe.run(document)
    return {overflow:document.documentElement.scrollWidth-innerWidth,issues,violations:axe.violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target).slice(0,5)]),ready:window.readyAt}
   })
   console.log(t,JSON.stringify(info),errors)
   results.push({width,height,t,...info,errors})
  }
  await p.close()
 }
 fs.writeFileSync(out+'/audit.json',JSON.stringify(results,null,2))
 if(results.some(r=>r.overflow||r.errors.length||r.issues.length||r.violations.some(v=>['serious','critical'].includes(v[1]))||r.ready>=2000))process.exitCode=1
 }finally{await b.close()}
})()
