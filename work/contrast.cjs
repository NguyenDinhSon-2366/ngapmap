const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const results=[]
 for(const [width,height] of [[375,812],[768,1024],[1440,900]]){
  const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'})
  await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
  await p.waitForSelector('.dot')
  for(const t of ['map','routes','sim','story']){
   if(t==='story'){await p.click('#demo');await p.click('#pause')}
   else await p.click('[data-tab='+t+']')
   const check=async()=>{
    const rows=await p.evaluate(()=>{
     const l=c=>c.match(/[0-9]+/g).slice(0,3).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0)
     const rows=[]
     for(const n of document.querySelectorAll('body *')){
      if(!n.clientWidth||!n.clientHeight||n.disabled||getComputedStyle(n).visibility==='hidden')continue
      if(!Array.from(n.childNodes).some(m=>m.nodeType===3&&m.textContent.trim())&&!['SELECT','INPUT'].includes(n.tagName))continue
      let parent=n
      while(parent&&getComputedStyle(parent).backgroundColor==='rgba(0, 0, 0, 0)')parent=parent.parentElement
      const fg=getComputedStyle(n).color,bg=getComputedStyle(parent).backgroundColor
      const v=(Math.max(l(fg),l(bg))+.05)/(Math.min(l(fg),l(bg))+.05)
      rows.push([+v.toFixed(3),n.textContent.slice(0,36),fg,bg])
     }
     return rows
    })
    results.push(...rows)
   }
   await check()
   if(width<921&&['map','routes'].includes(t)){await p.click('#handle');await check()}
  }
  await p.close()
 }
 results.sort((a,b)=>a[0]-b[0])
 console.log(results.length,results.slice(0,4))
 assert(results.every(r=>r[0]>=4.5))
 }finally{await b.close()}
})()
