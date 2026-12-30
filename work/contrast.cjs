const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const results=[]
 for(const [width,height] of [[360,640],[375,812],[768,1024],[1440,900]]){
  const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'})
  await p.route('**/*',r=>r.request().url().startsWith(process.env.NGAP_URL||'http://127.0.0.1:8045')?r.continue():r.abort())
  await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8045')
  await p.waitForSelector('#weather h1')
  for(const t of ['live','routes','sim','story']){
   if(t==='story'){await p.click('#demo');await p.waitForSelector('#pause');await p.click('#pause')}
   else if(t==='live')await p.click('[data-tab=map]')
   else await p.click('[data-tab='+t+']')
   const check=async()=>{
    await p.waitForTimeout(100)
    const rows=await p.evaluate(()=>{
     const parse=c=>{const m=c.match(/[0-9.]+/g);return m?m.slice(0,3).map(Number):[255,255,255]}
     const l=c=>parse(c).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0)
     const out=[]
     for(const n of document.querySelectorAll('body *')){
      if(!n.clientWidth||!n.clientHeight||n.disabled||getComputedStyle(n).visibility==='hidden')continue
      if(!Array.from(n.childNodes).some(m=>m.nodeType===3&&m.textContent.trim())&&!['SELECT','INPUT'].includes(n.tagName))continue
      let parent=n
      while(parent&&getComputedStyle(parent).backgroundColor==='rgba(0, 0, 0, 0)')parent=parent.parentElement
      const fg=getComputedStyle(n).color,bg=parent?getComputedStyle(parent).backgroundColor:'rgb(255, 255, 255)'
      const v=(Math.max(l(fg),l(bg))+.05)/(Math.min(l(fg),l(bg))+.05)
      out.push([+v.toFixed(3),(n.textContent||n.placeholder||'').slice(0,36),fg,bg])
     }
     return out
    })
    results.push(...rows)
   }
   await check()
   if(width<921&&t==='live'){await p.click('#handle');await check();await p.click('#handle')}
  }
  await p.close()
 }
 results.sort((a,b)=>a[0]-b[0])
 console.log('contrast checked:',results.length,'lowest:',results.slice(0,4))
 assert(results.every(r=>r[0]>=4.5),'Contrast < 4.5: '+JSON.stringify(results.filter(r=>r[0]<4.5).slice(0,5)))
 }finally{await b.close()}
})()
