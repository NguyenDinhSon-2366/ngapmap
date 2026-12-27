const {chromium}=require(process.argv[2]||'playwright-core')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  for(const [width,height] of [[375,812],[1440,900]]){
   const p=await b.newPage({viewport:{width,height}})
   await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000')
   await p.waitForSelector('#roads[data-ready]')
   await p.evaluate(()=>document.fonts.ready)
   for(const [tab,selector] of [['map','.dot'],['routes','#map .end'],['sim','#hydro']]){
    await p.click('[data-tab='+tab+']')
    await p.waitForSelector(selector)
    await p.screenshot({path:'work/before'+width+tab+'.png',animations:'disabled'})
   }
   await p.close()
  }
 }finally{await b.close()}
})()
