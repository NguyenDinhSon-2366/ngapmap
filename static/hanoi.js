const $=id=>document.getElementById(id)
const hasOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k)
const lastIndex=(arr,fn)=>{for(let i=arr.length-1;i>=0;i--)if(fn(arr[i],i))return i;return -1}
const lastItem=arr=>arr&&arr.length?arr[arr.length-1]:undefined
const randomHex=()=>{
 if(typeof crypto!=='undefined'){
  if(typeof crypto.randomUUID==='function')return crypto.randomUUID().replace(/-/g,'')
  if(typeof crypto.getRandomValues==='function'){
   const bytes=new Uint8Array(16)
   crypto.getRandomValues(bytes)
   return Array.from(bytes,b=>('0'+b.toString(16)).slice(-2)).join('')
  }
 }
 let out=''
 for(let i=0;i<32;i++)out+=Math.floor(Math.random()*16).toString(16)
 return out
}
function makeTimeoutErr(){
 try{return new DOMException('Timeout','TimeoutError')}
 catch{const e=new Error('Timeout');e.name='TimeoutError';return e}
}
function makeTimeoutSignal(ms,parent){
 const ctrl=new AbortController()
 let timedOut=false
 const onParent=()=>ctrl.abort(parent.reason)
 if(parent){
  if(parent.aborted)ctrl.abort(parent.reason)
  else parent.addEventListener('abort',onParent,{once:true})
 }
 const timer=setTimeout(()=>{timedOut=true;ctrl.abort(makeTimeoutErr())},ms)
 return {
  signal:ctrl.signal,
  isTimeout:()=>timedOut,
  clear:()=>{clearTimeout(timer);if(parent)parent.removeEventListener('abort',onParent)}
 }
}
const getStore=name=>{try{return window[name]}catch{return null}}
const readStorage=(storeName,key)=>{try{const s=getStore(storeName);return s?s.getItem(key):null}catch{return null}}
const writeStorage=(storeName,key,val)=>{try{const s=getStore(storeName);if(!s)return false;s.setItem(key,val);return true}catch{return false}}
const pos=([x,y])=>[y,x]
const bounds=[[20.990,105.835],[21.022,105.882]]
const city=[[20.56,105.28],[21.39,106.03]]
const map=L.map('map',{attributionControl:false,zoomControl:false,zoomSnap:0,maxZoom:19,minZoom:9,maxBounds:city,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false})
// Chỉ tải nền lưu sẵn (#roads) khi ô OSM lỗi trong vùng hỗ trợ hoặc khi mất mạng.
const tileLayer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19})
tileLayer.once('load',()=>map.getPane('tilePane').style.opacity=1)
tileLayer.on('tileerror',()=>{
 if(map.getBounds().intersects(L.latLngBounds(bounds)))ensureBackground()
})
tileLayer.addTo(map)
const markers=[],lines=L.layerGroup().addTo(map)
let lineKey='',features,bgPromise=null,locationPin,streetPin
const shortNames=['Minh Khai','Mạc Thị Bưởi','Bạch Mai','Bà Triệu','Hàng Chuối','Đại Cồ Việt']
function center(){
 if(planner.active)return planner.fit()
 if(live&&weatherTarget)return map.setView(weatherTarget.point,weatherTarget.zoom||15,{animate:false})
 if(!map.getSize().x||typeof cfg==='undefined'||!cfg||!cfg.locations){map.setView([21.005,105.845],13,{animate:false});return}
 const points=cfg.locations.map(p=>[+p.vi_do,+p.kinh_do])
 if(!mobile.matches){
  map.fitBounds(points,{paddingTopLeft:[64,innerWidth<1280?235:170],paddingBottomRight:[innerWidth<1280?550:510,90],animate:false})
  return
 }
 if(map.getSize().y<270){
  map.fitBounds(points,{paddingTopLeft:[24,59],paddingBottomRight:[98,56],animate:false})
  return
 }
 map.fitBounds(points,{paddingTopLeft:[34,84],paddingBottomRight:[80,75],animate:false})
}
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').trim()
const nowHanoiIso=()=>new Date(Date.now()+7*36e5).toISOString().slice(0,16)
const HANOI_AREAS=[
 ['Hoàn Kiếm',21.0285,105.8542],['Ba Đình',21.0338,105.8142],['Đống Đa',21.0181,105.8292],
 ['Hai Bà Trưng',21.0091,105.8576],['Cầu Giấy',21.0362,105.7906],['Thanh Xuân',20.9938,105.8114],
 ['Hoàng Mai',20.9742,105.8636],['Long Biên',21.0368,105.8950],['Tây Hồ',21.0686,105.8235],
 ['Bắc Từ Liêm',21.0706,105.7640],['Nam Từ Liêm',21.0173,105.7544],['Hà Đông',20.9719,105.7788],
 ['Sơn Tây',21.1382,105.5067],['Đông Anh',21.1369,105.8473],['Gia Lâm',21.0186,105.9395],
 ['Thanh Trì',20.9410,105.8435],['Hoài Đức',21.0227,105.7024],['Đan Phượng',21.0870,105.6728],
 ['Thường Tín',20.8697,105.8595],['Phú Xuyên',20.7422,105.9154],['Thanh Oai',20.8555,105.7697],
 ['Chương Mỹ',20.9228,105.7037],['Quốc Oai',20.9912,105.6416],['Thạch Thất',21.0537,105.5567],
 ['Phúc Thọ',21.1069,105.5528],['Ba Vì',21.1995,105.4241],['Mê Linh',21.1820,105.7204],
 ['Sóc Sơn',21.2572,105.8485],['Ứng Hòa',20.7336,105.7720],['Mỹ Đức',20.6928,105.7445]
]
function nearArea(latlng){
 let best=HANOI_AREAS[0][0],bestD=Infinity
 for(const [name,lat,lon] of HANOI_AREAS){
  const d=Math.hypot((latlng[0]-lat)*111,(latlng[1]-lon)*104)
  if(d<bestD){bestD=d;best=name}
 }
 return 'gần '+best
}
function formatStreetChoice(opt){
 if(opt.total<=1)return opt.name
 const ll=pos(opt.point)
 return opt.name+' · Nơi '+(opt.index+1)+' · '+nearArea(ll)+' · '+ll.map(v=>v.toFixed(5)).join(', ')
}
function paint(){
 if(!features||!map.getSize().x)return
 const canvas=$('roads')
 if(!canvas)return
 const z=map.getZoom(),dpr=Math.min(devicePixelRatio||1,2)
 const {x:w,y:h}=map.getSize()
 canvas.width=w*dpr;canvas.height=h*dpr
 const ctx=canvas.getContext('2d')
 ctx.scale(dpr,dpr)
 const a=map.latLngToContainerPoint(bounds[0]),b=map.latLngToContainerPoint(bounds[1])
 const sx=(b.x-a.x)/.047,sy=(b.y-a.y)/.032
 const X=x=>a.x+(x-105.835)*sx,Y=y=>a.y+(y-20.990)*sy
 const labels=[],seen=new Set()
 ctx.lineJoin='round';ctx.lineCap='round'
 for(const {k,n,rank,pts,polygon} of features){
  if(z<15&&k==='building'||z<13&&rank===3)continue
  ctx.beginPath()
  for(const [x,y] of pts)ctx.lineTo(X(x),Y(y))
  if(rank<3){
   ctx.fillStyle=['#c9e5cd','#acd9e9','#dedfd9'][rank];if(polygon)ctx.fill()
   if(k==='water'){ctx.strokeStyle='#acd9e9';ctx.lineWidth=2;ctx.stroke()}
  }else{
   ctx.strokeStyle=rank===5?'#fff9e9':'#fff'
   ctx.lineWidth=[1.1,2.7,4.6][rank-3]*Math.max(.68,2**(z-14))
   ctx.stroke()
   if(n&&n.length<25&&!seen.has(n)){
    const alley=/^(Ngõ|Ngách|Hẻm)(\s|$)/i.test(n)
    if((alley&&z>=16)||(!alley&&z>=18-rank)){
     const [x,y]=pts[Math.floor(pts.length/2)],u=X(x),v=Y(y)
     if(u>55&&u<w-55&&v>30&&v<h-36){labels.push([n,u,v,alley?0:rank]);seen.add(n)}
    }
   }
  }
 }
 const occupied=[]
 if(!live){
  markers.forEach((m,i)=>{
   const pt=map.latLngToContainerPoint(m.marker.getLatLng())
   const off=parseFloat(m.target.style.getPropertyValue('--offset'))||0
   const mx=pt.x-off
   occupied.push([mx,pt.y],[mx,pt.y-42])
   if(i===0)occupied.push([mx+74,pt.y-40])
   if(i===1)occupied.push([mx-14,pt.y-48])
  })
 }
 labels.sort((a,b)=>b[3]-a[3])
 ctx.font='600 12px Be Vietnam Pro, sans-serif';ctx.textAlign='center';ctx.strokeStyle='white';ctx.lineWidth=3;ctx.fillStyle='#51615c'
 for(const [name,x,y] of labels){
  if(occupied.some(([u,v])=>Math.abs(u-x)<145&&Math.abs(v-y)<44))continue
  occupied.push([x,y]);const s=name.replace(/^(Phố|Đường) /,'')
  ctx.strokeText(s,x,y);ctx.fillText(s,x,y)
 }
 canvas.dataset.ready='yes'
}
function spread(){
 if(!markers.length)return
 $('map').classList.toggle('far',map.getZoom()<14)
 const view=map.getBounds()
 map.eachLayer(layer=>{
  if(!(layer instanceof L.Marker))return
  const target=layer.getElement()
  if(target&&target.matches('.record,.past-pin'))target.hidden=!view.contains(layer.getLatLng())
 })
 const placed=[]
 for(const i of [0,1,2,3,4,5]){
  const m=markers[i],pt=map.latLngToContainerPoint(m.marker.getLatLng())
  let x=pt.x,y=pt.y
  const near=map.getZoom()>=12
  if(near&&i===1&&placed[0]&&Math.abs(x-placed[0].x)<49&&Math.abs(y-placed[0].y)<49)x=placed[0].x-50
  if(near&&i===4&&Math.abs(x-placed[3].x)<48)x=placed[3].x+49
  placed.push({x,y})
  m.target.style.setProperty('--offset',(pt.x-x)+'px')
  m.target.style.marginLeft=(x-pt.x-22)+'px'
  m.target.classList.toggle('compact',map.getSize().x<700||map.getZoom()<14)
 }
}
function updateAreaButton(){
 const btn=$('checkAreaWeather')
 if(!btn)return
 if(!live||planner.active||tab!=='map'){btn.hidden=true;return}
 const cur=weatherTarget?weatherTarget.point:[21.005,105.845]
 const dist=map.getCenter().distanceTo(L.latLng(cur[0],cur[1]))
 btn.hidden=dist<500
}
map.on('moveend resize',()=>{
 spread();paint();updateAreaButton()
 if(!live&&!planner.active){
  message('area',L.latLngBounds(bounds).contains(map.getCenter())?'':'Khu vực này chưa có điểm theo dõi mô phỏng. 6 điểm nằm ở Bách Khoa – Hai Bà Trưng.')
 }else{
  message('area')
 }
})
function ensureBackground(){
 if(features)return Promise.resolve()
 if(bgPromise)return bgPromise
 bgPromise=background().finally(()=>{if(!features)bgPromise=null})
 return bgPromise
}
async function background(){
 message('base')
 try{
  const geo=await get('/static/hanoi.geojson')
  if(!geo.features.length)throw Error()
  features=geo.features.map(({properties:{k,n},geometry:g})=>{
   const pts=g.type==='Polygon'?g.coordinates[0]:g.coordinates
   const rank=k==='park'?0:k==='water'?1:k==='building'?2:/primary|secondary|trunk|motorway/.test(k)?5:/tertiary|residential|unclassified/.test(k)?4:3
   return {k,n,rank,pts,polygon:g.type==='Polygon',line:g.type==='LineString'}
  }).sort((a,b)=>a.rank-b.rank)
  paint()
 }catch{
  const msg=L.latLngBounds(bounds).contains(map.getCenter())?'Thiếu nền dự phòng Bách Khoa. Vẫn có thể tìm đường và xem danh sách.':'Thiếu nền bản đồ ngoài Bách Khoa. Chuyển sang tìm đường hoặc xem danh sách.'
  message('base',msg,ensureBackground)
 }
}
const missing='Nguồn không nêu'
const noHistory='Không có dữ liệu không có nghĩa là đường không ngập.'
const roadName=s=>s.replace(/^(Phố|Đường) /,'')
const displayDate=s=>s.split('-').reverse().join('/')
const approximate='Vị trí gần đúng theo tên đường'
const pastLayer=L.layerGroup()
// Tên đường có ở nhiều nơi: chỉ đặt điểm khi bản tin nêu mốc nhận ra được. Số là thứ tự nơi trong duong.json.
const placed={'Bà Triệu':0,'Giải Phóng':0,'Huỳnh Thúc Kháng':0,'Lê Lợi':0,'Lạc Long Quân':0,'Nguyễn Khuyến':1,'Nguyễn Trãi':0,'Phan Bội Châu':0,'Thành Công':0,'Tây Sơn':0,'Tô Hiệu':0,'Đinh Tiên Hoàng':0}
const placeOf=(name,places)=>places.length===1?places[0]:places[placed[name]]
let cityRequest
function cityRoads(){
 if(!cityRequest){
  const t=makeTimeoutSignal(10000)
  cityRequest=get('/static/duong.json',{signal:t.signal})
   .finally(()=>t.clear())
   .catch(e=>{cityRequest=null;throw e})
 }
 return cityRequest
}
let roadRequest
function roadHistory(){
 if(!roadRequest){
  const t=makeTimeoutSignal(10000)
  roadRequest=get('/api/history?summary=true',{signal:t.signal})
   .finally(()=>t.clear())
   .catch(e=>{roadRequest=null;throw e})
 }
 return roadRequest
}
const reportDays=r=>r.count+' ngày ghi nhận ngập, gần nhất '+displayDate(r.latest)
const findHistoryKey=(roads,key)=>{
 if(!roads||!key)return null
 if(hasOwn(roads,key))return key
 const target=norm(roadName(key))
 for(const k of Object.keys(roads)){
  if(norm(roadName(k))===target)return k
 }
 return null
}
function findStreetOptions(query,cityData){
 const q=norm(query)
 if(!q)return []
 const bare=q.replace(/^(pho|duong) /,'')
 const keys=Object.keys(cityData)
 const exact=keys.filter(n=>norm(n)===q||norm(roadName(n))===bare)
 const list=exact.length?exact:keys.filter(n=>norm(n).includes(bare)).slice(0,8)
 const out=[]
 for(const name of list){
  const places=cityData[name]||[]
  places.forEach((pt,i)=>{
   out.push({name,point:pt,index:i,total:places.length})
  })
 }
 return out.slice(0,12)
}
function hideStreetList(){
 clearTimeout(streetInputTimer)
 streetSearchSeq++
 const list=$('streetList')
 if(!list)return
 list.hidden=true
 list.replaceChildren()
}
let selectedStreet=null,streetReq=0,streetInputTimer=null,streetSearchSeq=0
function patchStreetHistory(){
 const box=$('weather')
 if(!box||!selectedStreet)return
 const old=box.querySelector('.street-hist-line')
 const next=buildStreetHistoryLine(selectedStreet)
 if(old)old.replaceWith(next)
 else{
  const extra=box.querySelector('.weather-extra')
  if(extra)box.insertBefore(next,extra)
  else box.append(next)
 }
}
async function refreshStreetHistory(req,opt){
 const key=roadName(opt.name)
 if(selectedStreet&&req===streetReq){
  selectedStreet.histLoading=true
  selectedStreet.histError=false
  if(live)patchStreetHistory()
 }
 let roads=null
 try{roads=await roadHistory()}catch{roads=null}
 if(req!==streetReq||!selectedStreet||selectedStreet.key!==key)return
 const histKey=findHistoryKey(roads,key)
 const hasPlaced=hasOwn(placed,key)
 const isOtherBranch=!!roads&&opt.total>1&&hasPlaced&&opt.index!==placed[key]
 const hist=(!isOtherBranch&&histKey)?roads[histKey]:null
 selectedStreet.hist=hist
 selectedStreet.histLoading=false
 selectedStreet.histError=!roads
 selectedStreet.histCombined=!!roads&&opt.total>1&&!hasPlaced
 selectedStreet.histOtherBranch=isOtherBranch
 if(live){
  patchStreetHistory()
 }else{
  message('find',hist?key+' · '+reportDays(hist):roads?noHistory:'Chưa tải được lịch sử.')
 }
}
function applyStreetChoice(opt){
 clearTimeout(streetInputTimer)
 gpsRequest++
 const req=++streetReq
 hideStreetList()
 $('street').value=opt.name
 $('street').blur()
 const latlng=pos(opt.point)
 if(streetPin)streetPin.remove()
 streetPin=L.circleMarker(latlng,{radius:9,color:'#0b3a5b',fillColor:'#0a76ba',fillOpacity:.9,weight:3}).addTo(map)
 map.setView(latlng,16,{animate:false})
 const key=roadName(opt.name)
 const displayName=opt.total>1?opt.name+' · '+nearArea(latlng):opt.name
 selectedStreet={
  name:opt.name,
  displayName,
  opt,
  req,
  key,
  point:opt.point,
  latlng,
  duplicate:opt.total>1,
  hist:null,
  histLoading:true,
  histError:false,
  histCombined:false,
  histOtherBranch:false
 }
 if(live)selectWeather(latlng,displayName)
 refreshStreetHistory(req,opt)
}
function renderStreetOptions(opts,list){
 const hint=el('p','choice-hint',opts.some(o=>o.total>1)?'Có nhiều nơi trùng tên. Chọn đúng vị trí trước khi xem:':'Chọn tên đường:')
 list.append(hint)
 for(const opt of opts){
  const btn=el('button','',formatStreetChoice(opt))
  btn.type='button'
  btn.onclick=()=>applyStreetChoice(opt)
  list.append(btn)
 }
}
async function submitStreetSearch(){
 clearTimeout(streetInputTimer)
 const seq=++streetSearchSeq
 const raw=$('street').value
 const q=norm(raw)
 if(!q)return
 const list=$('streetList')
 list.replaceChildren()
 list.hidden=false
 let cityData
 try{cityData=await cityRoads()}
 catch{
  if(seq!==streetSearchSeq||$('street').value!==raw)return
  hideStreetList()
  message('find','Không tải được danh mục đường Hà Nội.',()=>submitStreetSearch())
  return
 }
 if(seq!==streetSearchSeq||$('street').value!==raw)return
 const opts=findStreetOptions(raw,cityData)
 if(!opts.length){
  hideStreetList()
  message('find','Không thấy tên đường này trong danh mục Hà Nội. Có thể chọn điểm trực tiếp trên bản đồ.')
  return
 }
 if(opts.length===1){
  applyStreetChoice(opts[0])
  return
 }
 renderStreetOptions(opts,list)
}
$('search').onsubmit=e=>{
 e.preventDefault()
 submitStreetSearch()
}
$('street').oninput=()=>{
 clearTimeout(streetInputTimer)
 const seq=++streetSearchSeq
 const raw=$('street').value.trim()
 if(!raw){hideStreetList();return}
 if(norm(raw).length<2){hideStreetList();return}
 streetInputTimer=setTimeout(async()=>{
  const value=$('street').value
  if(seq!==streetSearchSeq||norm(value).length<2)return
  let cityData
  try{cityData=await cityRoads()}catch{return}
  if(seq!==streetSearchSeq||$('street').value!==value)return
  const opts=findStreetOptions(value,cityData)
  const list=$('streetList')
  if(!opts.length){hideStreetList();return}
  list.replaceChildren()
  renderStreetOptions(opts,list)
  list.hidden=false
 },150)
}
$('street').onkeydown=e=>{
 if(e.key==='ArrowDown'&&!$('streetList').hidden){
  const first=$('streetList').querySelector('button')
  if(first){e.preventDefault();first.focus()}
 }
 if(e.key==='Escape')hideStreetList()
}
map.on('click movestart',hideStreetList)
$('pastLayer').onclick=async function(){
 if(map.hasLayer(pastLayer)){
  map.removeLayer(pastLayer)
  this.setAttribute('aria-pressed','false')
  $('fitPast').hidden=true
  message('past')
  return
 }
 if(this.getAttribute('aria-busy')==='true')return
 this.setAttribute('aria-busy','true')
 try{
  const [roads,cityData]=await Promise.all([roadHistory(),cityRoads()])
  pastLayer.clearLayers()
  for(const name of Object.keys(roads)){
   const point=hasOwn(cityData,name)&&placeOf(name,cityData[name])
   if(!point)continue
   const title=name+' · '+reportDays(roads[name])+' · '+approximate
   const icon=L.divIcon({html:el('i'),className:'past-pin',iconSize:[44,44]})
   const marker=L.marker(pos(point),{icon,title,zIndexOffset:-1000}).addTo(pastLayer)
   marker.on('click',()=>sources(-1,name))
   marker.on('add',()=>{
    const elNode=marker.getElement()
    if(elNode)elNode.onkeydown=e=>{
     if(e.key==='Enter'||e.key===' '){e.preventDefault();sources(-1,name)}
    }
   })
  }
  pastLayer.addTo(map)
  spread()
  this.setAttribute('aria-pressed','true')
  $('fitPast').hidden=false
  const pins=pastLayer.getLayers()
  message('past','Đang hiện '+pins.length+' đường từng ngập (giữ nguyên vùng đang xem). '+(Object.keys(roads).length-pins.length)+' đường chỉ có trong danh sách. '+noHistory)
 }catch{message('past','Chưa tải được lớp lịch sử. Hãy thử lại.',()=>$('pastLayer').click())}
 finally{this.removeAttribute('aria-busy')}
}
$('fitPast').onclick=()=>{
 const pins=pastLayer.getLayers()
 if(!pins.length)return
 map.fitBounds(L.latLngBounds(pins.map(m=>m.getLatLng())),{paddingTopLeft:[30,110],paddingBottomRight:[mobile.matches?70:400,60],animate:false})
}
let gpsRequest=0
function locate(){
 const id=++gpsRequest
 if(locationPin){locationPin.remove();locationPin=null}
 message('gps')
 message('area')
 const fail=text=>{
  if(id!==gpsRequest)return
  message('gps',text,locate)
  const box=$('msg-gps')
  if(!box)return
  const pickBtn=el('button','','Chọn trên bản đồ')
  pickBtn.onclick=()=>{
   message('gps')
   if(tab!=='routes'){view('routes')}
   $('pickA').click()
  }
  const close=el('button','','Đóng')
  close.onclick=()=>{message('gps');$('locate').focus()}
  box.append(pickBtn,close)
 }
 if(!navigator.geolocation)return fail('Trình duyệt không hỗ trợ định vị trên trang này.')
 navigator.geolocation.getCurrentPosition(({coords})=>{
  if(id!==gpsRequest)return
  const p=[coords.latitude,coords.longitude]
  if(!L.latLngBounds(city).contains(p))return fail('Vị trí nhận được nằm ngoài phạm vi bản đồ Hà Nội.')
  locationPin=L.circleMarker(p,{radius:8,color:'#0a76ba',fillColor:'#0a76ba',fillOpacity:.35}).addTo(map)
  map.setView(p,16,{animate:false})
  streetReq++
  selectedStreet=null
  selectWeather(p.map(v=>+v.toFixed(3)),'Vị trí của bạn')
 },error=>{
  if(error.code===1)fail('Chưa có quyền truy cập vị trí.')
  else if(error.code===3)fail('Đã hết thời gian chờ định vị.')
  else fail('Chưa lấy được vị trí.')
 },{timeout:6000})
}
$('locate').onclick=locate
let sourceData
function link(url,label){
 const a=el('a','',label)
 a.href=url;a.target='_blank';a.rel='noopener noreferrer'
 return a
}
function historySection(street){
 const section=el('details')
 section.id='archive'
 const heading=el('summary','','Lịch sử ngập Hà Nội 2025-2026')
 const content=el('div')
 section.append(heading,content)
 section.open=!!street
 section.ontoggle=async()=>{
  if(!section.open||content.childElementCount)return
  content.textContent='Đang tải…'
  try{
   const response=await fetch('/api/history')
   const data=await response.json()
   if(!response.ok){
    content.textContent=data.detail||'Chưa tải được lịch sử.'
    return
   }
   const query=el('input'),year=el('select'),filters=el('div','filters')
   query.value=street
   query.type='search';query.placeholder='Tìm theo tên đường'
   query.setAttribute('aria-label','Tên đường trong lịch sử')
   year.setAttribute('aria-label','Năm')
   year.append(new Option('Cả hai năm',''),new Option('2026'),new Option('2025'))
   filters.append(query,year)
   const count=el('p'),list=el('div','entries'),storms=el('details')
   count.setAttribute('role','status')
   storms.append(el('summary','','Trận mưa'),el('p','','Cách thống kê điểm ngập có thể khác nhau giữa hai năm. Năm chỉ lọc bảng trận mưa và các mục có ngày.'))
   const table=el('table')
   storms.append(table)
   const extra=el('details')
   extra.append(el('summary','',live?'Số đo và dự án':'Số đo, ngưỡng và dự án'))
   content.replaceChildren(el('p','',noHistory),filters,storms,extra,count,list)
   if(street)content.prepend(el('p','',approximate))
   const inYear=r=>r.ngay.startsWith(year.value)
   function filter(){
    const q=norm(query.value)
    const rows=data.diem_ngap.filter(r=>inYear(r)&&norm(r.ten_duong+' '+r.ten_diem).includes(q))
    count.textContent=rows.length+' kết quả'
    list.replaceChildren()
    for(const r of rows){
     const warning=r.loai==='nguy_co'
     const item=el('article')
     item.append(el('strong','',r.ten_diem),el('p',warning?'warning':'',(warning?'Cảnh báo trước':'Ghi nhận ngập')+' · '+displayDate(r.ngay)),
      el('p','','Bắt đầu: '+(r.gio_bat_dau||missing)+' · Kết thúc: '+(r.gio_het_ngap||missing)))
     if(r.ten_duong&&!norm(r.ten_diem).includes(norm(r.ten_duong)))item.append(el('p','',r.ten_duong))
     if(r.mo_ta_vi_tri&&!r.ten_diem.includes(r.mo_ta_vi_tri))item.append(el('p','',r.mo_ta_vi_tri))
     if(live&&r.mo_ta_do_sau&&!/cm/i.test(r.mo_ta_do_sau))item.append(el('p','',r.mo_ta_do_sau))
     if(!live)item.append(el('p','',(warning?'Độ sâu dự báo: ':'Độ sâu: ')+(r.do_sau_cm?r.do_sau_cm+' cm':r.mo_ta_do_sau||missing)))
     item.append(link(r.url,'Nguồn · Độ tin cậy '+r.do_tin_cay+(r.kiem_tra?' · '+r.kiem_tra:'')))
     list.append(item)
    }
   }
   function update(){
    filter()
    for(const a of extra.querySelectorAll('a'))a.hidden=!a.dataset.date.startsWith(year.value)
    table.replaceChildren()
    const head=table.insertRow()
    for(const text of ['Ngày và nguồn','Mưa lớn nhất (mm)','Trạm','Số điểm ngập'])head.append(el('th','',text))
    for(const r of data.tran_mua.filter(inYear)){
     const tr=table.insertRow()
     tr.insertCell().append(link(r.url,displayDate(r.ngay).replace(/\/(\d{4})$/,'/\u200b$1')))
     for(const v of [r.luong_mua_lon_nhat_mm,r.tram_lon_nhat,r.so_diem_ngap])tr.insertCell().textContent=v||missing
    }
   }
   query.oninput=filter;year.onchange=update
   for(const [title,rows,describe] of [
    ['Mưa đo được',data.mua_do_duoc,r=>[r.tram,r.tu_luc,r.den_luc,r.luong_mua_mm&&r.luong_mua_mm+' mm']],
    ['Ngưỡng công bố',data.nguong_cong_bo,r=>[r.nam,r.noi_dung,r.pham_vi,r.luong_mua_mm&&r.luong_mua_mm+' mm',r.thoi_luong_phut&&r.thoi_luong_phut+' phút']],
    ['Dự án thoát nước',data.du_an_thoat_nuoc,r=>[r.ten_cong_trinh,r.ngay_van_hanh,r.khu_vuc_anh_huong,r.mo_ta]]
   ]){
    if(live&&rows===data.nguong_cong_bo)continue
    const d=el('details')
    d.append(el('summary','',title))
    for(const r of rows){
     const a=link(r.url,describe(r).map(v=>v||missing).join(' · '))
     a.dataset.date=r.den_luc||r.nam||r.ngay_van_hanh||''
     d.append(a)
    }
    extra.append(d)
   }
   update()
  }catch{content.textContent='Chưa tải được lịch sử. Thu gọn rồi mở lại để thử.'}
 }
 return section
}
async function sources(index,street=''){
 const dlg=$('sources')
 const box=$('sourceContent')
 box.textContent='Đang tải…'
 if(typeof dlg.showModal==='function')dlg.showModal()
 else dlg.setAttribute('open','')
 box.scrollTop=0
 try{
  sourceData=sourceData||await get('/api/sources')
  box.replaceChildren()
  const allPts=cfg?[...cfg.locations,...cfg.records]:[]
  const p=index>=0?allPts[index]:null
  const add=(tag,text)=>box.append(el(tag,'',text))
  if(p){
   add('h2',p.ten)
   if(p.loai){
    add('p',(p.loai==='ngap'?'Từng ghi nhận ngập':'Từng được cảnh báo, chưa có tin ghi nhận ngập')+' · Vị trí gần đúng theo tên phố')
    if(p.ghi_chu)add('p',p.ghi_chu)
    add('p','Chưa có điểm theo dõi, nên không có độ sâu và nguy cơ mô phỏng.')
   }else add('p',p.trang_thai==='nguồn yếu'?'Nguồn chưa chắc chắn':'Tọa độ gần đúng · '+p.ngay_ghi_nhan)
   box.append(link(p.url,'Nguồn vị trí và ghi nhận'))
   add('p','Các bản tin cùng đường có thể thuộc đoạn khác.')
  }else{
   box.append(historySection(street))
   add('h2','Nguồn và giới hạn')
   if(sourceData.historyLatest)add('p','Mốc ghi nhận mới nhất trong kho Hà Nội 2025–2026: '+displayDate(sourceData.historyLatest)+'.')
   add('p','Mưa trạm và khoảng giờ lấy từ bản tin. Mưa từng phút, độ sâu và sáu bộ tham số bể là giả định. Năm trận dùng khi hiệu chỉnh không chứng minh độ chính xác.')
   if(!live)add('p','Mốc 10 cm là quy ước của mô phỏng, không phải ngưỡng an toàn cho xe máy hay ô tô. Theo Sở Xây dựng Hà Nội (7/2026), ngập úng từ 30 cm và kéo dài quá 30 phút, dưới mức đó là dềnh nước.')
   box.append(link('https://baotintuc.vn/ha-noi-ghi-nhan-hon-10-diem-denh-nuoc-sau-tran-mua-rang-sang-post911433.html','Bản tin 25/7/2026'))
   add('p','Ngưỡng thành phố không áp dụng riêng từng phố. 10/9/2026 ghi nhận 41 mm, chưa rõ thời lượng, Minh Khai vẫn ngập.')
   add('p','Nền © OpenStreetMap contributors · ODbL · 27/12/2026. Tuyến OSRM ô tô từ cổng Bách Khoa, chưa tính ùn tắc. Điểm cách đỉnh tuyến tối đa 50 m được tính là đi qua.')
   add('p','Toàn Hà Nội dùng đường từ OpenStreetMap. NgậpMap không lưu vị trí trên máy chủ. Nếu bạn bấm Lưu tuyến, tối đa 2 tuyến quen (gồm tọa độ A/B) được giữ cục bộ trên trình duyệt này. Khi bấm Tìm tuyến, trình duyệt gửi tọa độ A/B tới OSRM và tọa độ điểm đến tới Open-Meteo. Lịch sử theo tên đường chỉ dùng để tra cứu.')
   add('p','Ở chế độ Hiện tại, Open-Meteo nhận tọa độ đường đã tìm, vị trí GPS hoặc vùng bạn chọn khi bấm "Xem mưa vùng này" (làm tròn 3 chữ số thập phân). Thời tiết theo khu vực độc lập với 6 điểm mô phỏng.')
   box.append(link('https://project-osrm.org/','OSRM · Tuyến ô tô'))
   box.append(link('https://www.openstreetmap.org/copyright','OpenStreetMap'),link('https://open-meteo.com/','Open-Meteo · mô hình khu vực'))
   add('h2','Mưa đo và mô hình (mm)')
   const table=el('table')
   for(const row of [['Khoảng giờ','Đo','Mô hình'],...sourceData.comparison.map(r=>[r.khoang_thoi_gian,r.luong_mua_do_mm,r.open_meteo_cung_khoang_mm])]){
    const tr=el('tr');for(const v of row)tr.append(el(table.children.length?'td':'th','',v));table.append(tr)
   }
   box.append(table)
   for(const r of sourceData.comparison)box.append(link(r.url,r.ghi_chu))
   for(const [title,items] of [['Ngưỡng công bố',sourceData.limits],['Mưa đo được',sourceData.measured]]){
    const d=el('details');d.append(el('summary','',title))
    for(const r of items)d.append(link(r.url,r.nam?r.nam+' · '+r.luong_mua_mm+' mm / '+r.thoi_luong_phut+' phút · '+r.noi_dung:r.tram+' · '+(r.tu_luc||r.den_luc)+' · '+r.luong_mua_mm+' mm'))
    box.append(d)
   }
  }
  add('h2','Lịch sử Hai Bà Trưng (kho riêng)')
  for(const r of sourceData.history){
   if(p&&!['Minh Khai','Mạc Thị Bưởi','Bạch Mai|Thanh Nhàn','Bà Triệu','Hàng Chuối','Đại Cồ Việt|Giải Phóng',...(cfg?cfg.records.map(r=>r.ten):[])][index].split('|').some(x=>r.ten_duong.includes(x)))continue
   const kind={ngap:'Ghi nhận ngập',nguy_co:'Cảnh báo trước',dong_nuoc:'Dềnh nước'}[r.loai]
   box.append(link(r.url,(r.ngay||'Chưa rõ ngày')+' · '+kind+' · '+r.ten_diem+(!live&&r.do_sau_cm?(r.loai==='nguy_co'?' · Dự báo ':' · Theo tin ')+r.do_sau_cm+' cm':'')))
  }
 }catch{box.textContent='Chưa tải được nguồn. Đóng và mở lại để thử.'}
}
$('info').onclick=()=>sources(-1)
$('close').onclick=()=>{
 const dlg=$('sources')
 if(typeof dlg.close==='function')dlg.close()
 else dlg.removeAttribute('open')
}
const viTime=s=>s.slice(11,16)+' '+s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4)
function rainIntensity(mm1h,mm15){
 if(mm1h>=50)return ['Mưa rất to · 1 giờ (mô hình)','rain-severe']
 if(mm1h>=25)return ['Mưa to–rất to · 1 giờ (mô hình)','rain-heavy']
 if(mm1h>=10)return ['Mưa to · 1 giờ (mô hình)','rain-mod']
 if(mm1h>=2)return ['Mưa vừa · 1 giờ (mô hình)','rain-mod']
 if(mm15>0)return ['Có mưa gần đây (15p: '+fmt(mm15)+' mm · mô hình)','rain-light']
 if(mm1h>0)return ['Mưa nhỏ · 1 giờ (mô hình)','rain-light']
 return ['Không mưa','rain-none']
}
const weatherMem=new Map()
// Chỉ Bách Khoa có bản lưu trên máy chủ. Các vị trí khác gọi trực tiếp Open-Meteo (cache bộ nhớ 5 phút).
async function browserWeather(lat=21.005,lon=105.845,parentSignal,force=false){
 const memKey=Number(lat).toFixed(2)+','+Number(lon).toFixed(2)
 if(!force){
  const cached=weatherMem.get(memKey)
  if(cached&&Date.now()-cached.at<5*60e3)return cached.data
 }
 const t=makeTimeoutSignal(8000,parentSignal)
 try{
  const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=Asia/Bangkok&current=temperature_2m,relative_humidity_2m,wind_speed_10m,rain&minutely_15=rain&hourly=rain,precipitation_probability&past_days=1&forecast_days=4`,{signal:t.signal})
  if(!r.ok)throw Error(String(r.status))
  const {current:c,hourly:h,minutely_15:m}=await r.json()
  const num=(v,low=0,high=1000)=>{if(typeof v!=='number'||!(v>=low&&v<=high))throw Error('số liệu sai');return v}
  const i=h.time.indexOf(c.time.slice(0,14)+'00')+1
  const qIdx=lastIndex(m.time,x=>x<=c.time)
  if(i<24||h.time.length<i+48||qIdx<0)throw Error('thiếu giờ')
  const rain=h.rain.map(v=>num(v)),updated=new Date(Date.now()+7*36e5).toISOString().slice(0,19)
  const nowMs=Date.parse(updated+'Z'),srcMs=Date.parse(c.time+'Z')
  const data={time:c.time,updated,fallback:false,old:nowMs-srcMs>72e5||srcMs-nowMs>3e5,
   temp:num(c.temperature_2m,-90,65),humidity:num(c.relative_humidity_2m,0,100),wind:num(c.wind_speed_10m),rain:num(c.rain),quarter:num(m.rain[qIdx]),
   totals:[1,3,24].map(k=>Math.round(rain.slice(i-k,i).reduce((a,b)=>a+b,0)*100)/100),
   hours:h.time.slice(i,i+48).map((tm,k)=>[tm,rain[i+k],num(h.precipitation_probability[i+k],0,100)])}
  if(weatherMem.size>=20)weatherMem.delete(weatherMem.keys().next().value)
  weatherMem.set(memKey,{at:Date.now(),data})
  return data
 }finally{t.clear()}
}
let weatherTarget,weatherRequest,lastWeatherAt=0
function selectWeather(point,label,force=false){
 weatherTarget=point?{point,label,zoom:map.getZoom()}:null
 updateAreaButton()
 if(live)weather(force)
}
$('checkAreaWeather').onclick=()=>{
 gpsRequest++
 const {lat,lng}=map.getCenter()
 const point=[+lat.toFixed(3),+lng.toFixed(3)]
 streetReq++
 selectedStreet=null
 if(streetPin){streetPin.remove();streetPin=null}
 selectWeather(point,'Tâm bản đồ ('+point.join(', ')+')')
}
async function weather(force=false){
 const box=$('weather')
 const label=weatherTarget?weatherTarget.label:'Bách Khoa'
 if(weatherRequest)weatherRequest.abort()
 weatherRequest=new AbortController()
 const signal=weatherRequest.signal
 const head=el('div','weather-head')
 head.append(el('h1','',label),el('p','meta-line','Đang tải mưa Open-Meteo…'))
 const quickActions=buildWeatherActions()
 box.replaceChildren(head,quickActions,el('p','obs-limit','Chưa có số đo ngập tại đây'))
 if(selectedStreet)box.append(buildStreetHistoryLine(selectedStreet))
 try{
  const [lat,lon]=weatherTarget?weatherTarget.point:[]
  const forecast=()=>browserWeather(lat,lon,signal,force)
  const w=weatherTarget?await forecast():await get('/api/weather',{signal}).catch(forecast)
  if(signal.aborted)return
  lastWeatherAt=Date.now()
  const [rainText,rainCls]=rainIntensity(w.totals[0],w.quarter)
  const nowIso=nowHanoiIso()
  const future=w.hours.filter(h=>h[0]>nowIso)
  const next=future.find(h=>h[1]>0)
  const peak=future.length?future.reduce((best,cur)=>cur[1]>best[1]?cur:best,future[0]):null
  const isStale=w.old||!future.length
  const flags=[]
  if(isStale)flags.push('Dữ liệu cũ')
  if(w.fallback)flags.push('Bản lưu')
  const metaText=(flags.length?flags.join(' · ')+' · ':'')+'Dữ liệu '+viTime(w.time)+' · Tải '+viTime(w.updated).slice(0,5)
  const top=el('div','weather-head')
  const badgeRow=el('div','weather-badges')
  badgeRow.append(el('span','rain-pill '+rainCls,rainText))
  if(isStale)badgeRow.append(el('span','stale-pill','Dữ liệu cũ'))
  if(w.fallback)badgeRow.append(el('span','stale-pill','Bản lưu'))
  top.append(el('h1','',label),el('p','meta-line',metaText))
  const rainNow=el('div','rain-now')
  rainNow.append(el('strong','','Mưa 15p: '+fmt(w.quarter)+' mm · 1 giờ qua: '+fmt(w.totals[0])+' mm'))
  const nextSummary=!future.length?'Bản lưu cũ — không còn mốc dự báo cho giờ tới':
   next?'Dự báo mưa kế tiếp: '+viTime(next[0])+' (~'+fmt(next[1])+' mm)':future.length+' giờ tới: chưa dự báo mưa'
  const rainNext=el('p','rain-next',nextSummary)
  const obsLimit=el('p','obs-limit','Chưa có số đo ngập tại đây · Open-Meteo là mô hình khu vực')
  const streetInfo=selectedStreet?buildStreetHistoryLine(selectedStreet):null
  const actions=buildWeatherActions()
  const detail=el('div','weather-extra')
  detail.append(el('h2','',future.length?'Dự báo '+future.length+' giờ tới (tách riêng hiện tại)':'Dự báo (bản lưu đã hết hạn)'),el('p','',nextSummary))
  if(peak&&peak[1]>=10)detail.append(el('p','warn-note','Dự báo mưa đáng kể lúc '+viTime(peak[0])+' (~'+fmt(peak[1])+' mm/giờ · '+peak[2]+'%)'))
  detail.append(el('p','','Nhiệt độ '+fmt(w.temp)+' °C · Độ ẩm '+w.humidity+'% · Gió '+fmt(w.wind)+' km/h'),
   el('p','','Tổng mưa 1 / 3 / 24 giờ qua: '+w.totals.map(fmt).join(' / ')+' mm'),
   el('p','','Nhãn cường độ chỉ theo lượng mưa 1 giờ qua của mô hình Open-Meteo (tham khảo, không có ngưỡng chuẩn tại từng phố) và không suy diễn độ sâu ngập mặt đường.'))
  const retry=el('button','ghost-btn','Cập nhật lại');retry.id='retryWeather';retry.onclick=()=>weather(true)
  if(future.length){
   const chart=el('div','hourly'),max=Math.max(1,...future.map(r=>r[1]))
   chart.tabIndex=0
   for(const [tm,mm,p] of future){
    const column=el('div','',fmt(mm)+' mm'),bar=el('i')
    bar.style.height=mm/max*80+'px'
    column.append(bar,el('b','',p+'%'),el('span','',tm.slice(11,16)),el('span','',tm.slice(8,10)+'/'+tm.slice(5,7)))
    chart.append(column)
   }
   detail.append(chart)
  }
  detail.append(retry)
  box.replaceChildren(top,rainNow,badgeRow,rainNext,actions,obsLimit)
  if(streetInfo)box.append(streetInfo)
  box.append(detail)
 }catch{
  if(signal.aborted)return
  const errHead=el('div','weather-head')
  errHead.append(el('h1','',label),el('p','warn-note','Chưa tải được mưa Open-Meteo tại '+label))
  const retry=el('button','ghost-btn','Thử lại');retry.id='retryWeather';retry.onclick=()=>weather(true)
  const acts=buildWeatherActions()
  acts.append(retry)
  box.replaceChildren(errHead,acts,el('p','obs-limit','Chưa có số đo ngập tại đây · Không coi lỗi mạng là không mưa'))
  if(selectedStreet)box.append(buildStreetHistoryLine(selectedStreet))
 }
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&live&&tab==='map'&&lastWeatherAt&&Date.now()-lastWeatherAt>15*60e3)weather(true)
})
function buildStreetHistoryLine(st){
 const wrap=el('div','street-hist-line')
 if(st.histLoading){
  wrap.textContent='Đang kiểm tra lịch sử ngập cho '+st.key+'…'
 }else if(st.histError){
  wrap.append(el('span','','Chưa kiểm tra được lịch sử ngập cho '+st.key+'. '))
  const btn=el('button','ghost-btn','Thử lại lịch sử')
  btn.id='retryStreetHist'
  btn.type='button'
  btn.onclick=()=>refreshStreetHistory(st.req,st.opt)
  wrap.append(btn)
 }else if(st.hist){
  wrap.textContent='Lịch sử 2025–2026: '+reportDays(st.hist)+(st.histCombined?' (tính chung các nơi trùng tên)':'')+'. '+approximate+'.'
 }else if(st.histOtherBranch){
  wrap.textContent='Bản tin ghi nhận ở vị trí khác cùng tên đường '+st.key+'. Chưa có ghi nhận rõ ràng tại đoạn đã chọn. '+noHistory
 }else{
  wrap.textContent='Chưa có ghi nhận ngập 2025–2026 cho '+st.key+'. '+noHistory
 }
 return wrap
}
function buildWeatherActions(){
 const row=el('div','weather-cta')
 if(selectedStreet){
  const go=el('button','primary','Đến đây')
  go.id='goHereBtn'
  go.type='button'
  go.onclick=()=>{
   planner.setDestination(selectedStreet.point,selectedStreet.displayName)
   view('routes')
  }
  const srcBtn=el('button','ghost-btn','Xem nguồn')
  srcBtn.type='button'
  srcBtn.onclick=()=>sources(-1,selectedStreet.key)
  row.append(go,srcBtn)
 }else{
  const go=el('button','primary','Tìm tuyến ô tô')
  go.id='quickRouteBtn'
  go.type='button'
  go.onclick=()=>view('routes')
  row.append(go)
 }
 return row
}
