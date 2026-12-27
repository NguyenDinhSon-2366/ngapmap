const {chromium}=require(process.argv[2])
;(async()=>{const b=await chromium.launch({channel:'chrome'})
for(const [width,height] of [[375,812],[1440,900]]){
 const p=await b.newPage({viewport:{width,height}})
 await p.goto('http://127.0.0.1:8000')
 await p.waitForSelector('.pin')
 for(const t of ['map','routes','sim']){
 await p.click('[data-tab='+t+']')
 await p.waitForTimeout(350)
 await p.screenshot({path:'work/before'+width+t+'.png'})
 }
}await b.close()})()
