const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const ctx=await b.newContext({viewport:{width:1440,height:900}})
 const a=await ctx.newPage(),other=await ctx.newPage()
 for(const p of [a,other]){
   p.setDefaultTimeout(4000)
   await p.route('https://tile.openstreetmap.org/**',r=>r.abort())
   await p.goto(process.env.NGAP_URL||'http://127.0.0.1:8000/')
   await p.waitForSelector('.dot')
 }
 const id=p=>p.evaluate(()=>sessionStorage.session)
 assert.notEqual(await id(a),await id(other))
 await a.click('#vote0true')
 await a.waitForSelector('.zone .quality:text-matches("1 phản ánh")')
 assert.match(await a.locator('#time').textContent(),/75/)
 await other.reload()
 await other.waitForSelector('.dot')
 await other.locator('#minute').press('Home')
 await other.locator('#minute').fill('75')
 assert.equal(await other.locator('#time').textContent(),'Phút 75')
 assert.equal(await other.locator('.zone .quality').first().textContent(),'')
 console.log('Independent tabs, same device: OK')
 }finally{await b.close()}
})()
