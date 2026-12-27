const $=id=>document.getElementById(id)
const pos=([x,y])=>[y,x]
const bounds=[[20.990,105.835],[21.022,105.882]]
const city=[[20.56,105.28],[21.39,106.03]]
const map=L.map('map',{attributionControl:false,zoomControl:false,zoomSnap:0,maxZoom:19,minZoom:9,maxBounds:city,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false})
// Ô nào không tải được thì nền đã lưu (#roads) bên dưới hiện ra.
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19}).once('load',()=>map.getPane('tilePane').style.opacity=1).addTo(map)
const markers=[],lines=L.layerGroup().addTo(map)
let lineKey='',features,locationPin
const shortNames=['Minh Khai','Mạc Thị Bưởi','Bạch Mai','Bà Triệu','Hàng Chuối','Đại Cồ Việt']
const streetIndex=new Map()
function center(){
 if(!map.getSize().x){map.setView([21.005,105.845],13);return}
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
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replaceAll('đ','d').trim()
function paint(){
 if(!features||!map.getSize().x)return
 const z=map.getZoom(),canvas=$('roads'),dpr=Math.min(devicePixelRatio,2)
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
 markers.forEach((m,i)=>{
  const pt=map.latLngToContainerPoint(m.marker.getLatLng())
  const off=parseFloat(m.target.style.getPropertyValue('--offset'))||0
  const mx=pt.x-off
  occupied.push([mx,pt.y],[mx,pt.y-42])
  if(i===0)occupied.push([mx+74,pt.y-40])
  if(i===1)occupied.push([mx-14,pt.y-48])
 })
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
map.on('moveend resize',()=>{
 spread();paint()
 message('area',L.latLngBounds(bounds).contains(map.getCenter())?'':'Khu vực này chưa có điểm theo dõi ngập.')
})
async function background(){
 message('base')
 try{
  const geo=await get('/static/hanoi.geojson')
  if(!geo.features.length)throw Error()
  features=geo.features.map(({properties:{k,n},geometry:g})=>{
   const pts=g.type==='Polygon'?g.coordinates[0]:g.coordinates
   const rank=k==='park'?0:k==='water'?1:k==='building'?2:/primary|secondary|trunk|motorway/.test(k)?5:/tertiary|residential|unclassified/.test(k)?4:3
   if(n&&rank>=3&&!streetIndex.has(n))streetIndex.set(n,pts[Math.floor(pts.length/2)])
   return {k,n,rank,pts,polygon:g.type==='Polygon'}
  }).sort((a,b)=>a.rank-b.rank)
  paint()
 }catch{message('base','Thiếu nền bản đồ. Điểm và tuyến vẫn hiển thị.',background)}
}
$('search').onsubmit=e=>{
 e.preventDefault()
 const q=norm($('street').value)
 const name=[...streetIndex.keys()].find(n=>q&&norm(n).includes(q))
 if(!name){message('find','Chỉ tìm được đường trong khu Bách Khoa, Hai Bà Trưng.',()=>message('find'));return}
 message('find');map.setView(pos(streetIndex.get(name)),16)
 $('street').value=name
}
$('locate').onclick=()=>{
 const fail=()=>message('gps','Không lấy được vị trí hoặc vị trí ngoài Hà Nội.',()=>message('gps'))
 if(!navigator.geolocation)return fail()
 navigator.geolocation.getCurrentPosition(({coords})=>{
  const p=[coords.latitude,coords.longitude]
  if(!L.latLngBounds(city).contains(p))return fail()
  locationPin?.remove();locationPin=L.circleMarker(p,{radius:8,color:'#0a76ba'}).addTo(map)
  map.setView(p,16)
 },fail,{timeout:6000})
}
let meteo,sourceData
function link(url,label){
 const a=el('a','',label)
 a.href=url;a.target='_blank';a.rel='noopener noreferrer'
 return a
}
async function sources(index){
 const box=$('sourceContent')
 box.textContent='Đang tải…'
 $('sources').showModal()
 try{
  sourceData??=await get('/api/sources')
  box.replaceChildren()
  const p=[...cfg.locations,...cfg.records][index]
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
   add('h2','Nguồn và giới hạn')
   add('p','Mưa trạm và khoảng giờ lấy từ bản tin. Mưa từng phút, độ sâu và sáu bộ tham số bể là giả định. Năm trận dùng khi hiệu chỉnh không chứng minh độ chính xác.')
   add('p','Mốc 10 cm dùng cho xe máy trong mô phỏng. Theo Sở Xây dựng Hà Nội (7/2026), ngập úng từ 30 cm và kéo dài quá 30 phút, dưới mức đó là dềnh nước.')
   box.append(link('https://baotintuc.vn/ha-noi-ghi-nhan-hon-10-diem-denh-nuoc-sau-tran-mua-rang-sang-post911433.html','Bản tin 25/7/2026'))
   add('p','Ngưỡng thành phố không áp dụng riêng từng phố. 10/9/2026 ghi nhận 41 mm, chưa rõ thời lượng, Minh Khai vẫn ngập.')
   add('p','Nền © OpenStreetMap contributors · ODbL · 27/12/2026. Tuyến OSRM ô tô từ cổng Bách Khoa, chưa tính ùn tắc. Điểm cách đỉnh tuyến tối đa 50 m được tính là đi qua.')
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
  add('h2','Lịch sử theo nguồn')
  for(const r of sourceData.history){
   if(p&&!['Minh Khai','Mạc Thị Bưởi','Bạch Mai|Thanh Nhàn','Bà Triệu','Hàng Chuối','Đại Cồ Việt|Giải Phóng',...cfg.records.map(r=>r.ten)][index].split('|').some(x=>r.ten_duong.includes(x)))continue
   const kind={ngap:'Ghi nhận ngập',nguy_co:'Cảnh báo trước',dong_nuoc:'Dềnh nước'}[r.loai]
   box.append(link(r.url,(r.ngay||'Chưa rõ ngày')+' · '+kind+' · '+r.ten_diem+(r.do_sau_cm?(r.loai==='nguy_co'?' · Dự báo ':' · Theo tin ')+r.do_sau_cm+' cm':'')))
  }
 }catch{box.textContent='Chưa tải được nguồn. Đóng và mở lại để thử.'}
}
$('info').onclick=()=>sources(-1)
$('close').onclick=()=>$('sources').close()
const viTime=s=>s.slice(11,16)+' '+s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4)
// Dự phòng khi máy chủ không lấy được Open-Meteo (IP chung trên máy chủ miễn phí hay bị từ chối). Cùng cách tính với weather.py.
async function browserWeather(){
 const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=21.005&longitude=105.845&timezone=Asia/Bangkok&current=temperature_2m,relative_humidity_2m,wind_speed_10m,rain&minutely_15=rain&hourly=rain,precipitation_probability&past_days=1&forecast_days=4',{signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error(String(r.status))
 const {current:c,hourly:h,minutely_15:m}=await r.json()
 const num=(v,low=0,high=1000)=>{if(typeof v!=='number'||!(v>=low&&v<=high))throw Error('số liệu sai');return v}
 const i=h.time.indexOf(c.time.slice(0,14)+'00')+1,quarter=m.rain[m.time.findLastIndex(t=>t<=c.time)]
 if(i<24||h.time.length<i+48)throw Error('thiếu giờ')
 const rain=h.rain.map(v=>num(v)),updated=new Date(Date.now()+7*36e5).toISOString().slice(0,19)
 return {time:c.time,updated,fallback:false,old:Date.parse(updated+'Z')-Date.parse(c.time+'Z')>72e5,
  temp:num(c.temperature_2m,-90,65),humidity:num(c.relative_humidity_2m,0,100),wind:num(c.wind_speed_10m),rain:num(c.rain),quarter:num(quarter),
  totals:[1,3,24].map(k=>Math.round(rain.slice(i-k,i).reduce((a,b)=>a+b,0)*100)/100),
  hours:h.time.slice(i,i+48).map((t,k)=>[t,rain[i+k],num(h.precipitation_probability[i+k],0,100)])}
}
async function weather(){
 const box=$('weather')
 box.textContent='Đang tải thời tiết…'
 try{
  const w=await get('/api/weather').catch(browserWeather)
  const next=w.hours.find(h=>h[1]>0)
  box.replaceChildren(el('h1','',fmt(w.temp)+' °C · Bách Khoa'),el('p','',(w.old?'Dữ liệu cũ · ':'')+(w.fallback?'Bản lưu · ':'')+'Cập nhật '+viTime(w.updated)),
   el('p','','Độ ẩm '+w.humidity+'% · Gió '+fmt(w.wind)+' km/h'),
   el('h2','','Mưa hiện tại '+fmt(w.rain)+' mm · 15 phút '+fmt(w.quarter)+' mm'),
   el('p','','Mưa 1 / 3 / 24 giờ qua: '+w.totals.map(fmt).join(' / ')+' mm'),
   el('p','',next?'Giờ mưa kế tiếp: '+viTime(next[0]):'Chưa dự báo mưa trong 48 giờ'),
   el('h2','',Math.max(w.totals[0],...w.hours.map(h=>h[1]))>=50?'Có tín hiệu mưa lớn':'Chưa có tín hiệu mưa lớn'),
   el('p','','Nguy cơ tham khảo cấp khu vực. Open-Meteo là mô hình, không phải trạm đo tại phố và thường thấp hơn thực tế khi mưa rất lớn.'),
   el('h2','','Mưa 48 giờ tới'))
  const chart=el('div','hourly'),max=Math.max(1,...w.hours.map(r=>r[1]))
  chart.tabIndex=0
  for(const [time,mm,p] of w.hours){
   const column=el('div','',fmt(mm)+' mm'),bar=el('i')
   bar.style.height=mm/max*80+'px'
   column.append(bar,el('b','',p+'%'),el('span','',time.slice(11,16)),el('span','',time.slice(8,10)+'/'+time.slice(5,7)))
   chart.append(column)
  }
  box.append(chart)
 }catch{box.textContent='Chưa có thời tiết. Vẫn có thể xem bản đồ và phát lại.'}
 const retry=el('button','','Cập nhật lại');retry.onclick=weather;box.append(retry)
}
