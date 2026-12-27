const planner=(()=>{
 const mode=$('routeMode'),form=$('cityForm'),submit=$('findRoute')
 const status=$('routeStatus'),weatherBox=$('routeWeather'),results=$('cityResults')
 const points=['origin','destinationRoad'].map((id,i)=>({
  input:$(id),list:$(id+'List'),pick:$(i?'pickB':'pickA'),letter:i?'B':'A'
 }))
 const layer=L.featureGroup(),area=L.latLngBounds(city)
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&area.contains(pos(p))
 const coordinates=p=>pos(p).map(v=>v.toFixed(5)).join(', ')
 let roads,entries,picking,request,gps=0,paths=[]
 function fit(){
  const box=layer.getBounds()
  if(!box.isValid())return map.setView([21.02,105.82],12,{animate:false})
  map.fitBounds(box,{maxZoom:16,paddingTopLeft:[24,26],paddingBottomRight:[78,48],animate:false})
 }
 function draw(){
  layer.clearLayers()
  for(const path of paths)layer.addLayer(path)
  for(const {point,letter} of points){
   if(!point)continue
   const icon=L.divIcon({html:el('b','end',letter),className:'city-end',iconSize:[30,30]})
   L.marker(pos(point),{icon,interactive:false,keyboard:false}).addTo(layer)
  }
 }
 function pick(target){
  picking=target
  for(const p of points)p.pick.setAttribute('aria-pressed',p===target)
  $('pickHint').hidden=!target
  $('map').classList.toggle('picking',!!target)
  if(target){
   $('pickHint').textContent='Chọn '+target.letter+' trên bản đồ hoặc dùng phím mũi tên rồi Enter tại tâm. Esc để hủy.'
   $('map').focus()
  }
 }
 function reset(){
  request?.abort()
  request=null
  paths=[]
  submit.disabled=false
  submit.lastChild.textContent='Tìm tuyến'
  status.textContent=''
  weatherBox.replaceChildren()
  results.replaceChildren()
  pick(null)
  draw()
 }
 function fail(text){
  submit.disabled=false
  status.textContent=text
  submit.lastChild.textContent='Thử lại'
  status.scrollIntoView({block:'nearest'})
 }
 function choose(p,point,name){
  if(!valid(point)){fail('Điểm nằm ngoài phạm vi bản đồ Hà Nội.');return}
  if(p===points[0])gps++
  p.input.value=name||coordinates(point)
  p.point=point
  p.list.replaceChildren()
  reset()
  fit()
  status.textContent='Đã chọn '+p.letter+' · '+p.input.value
  p.input.focus()
 }
 function matches(p,exactOnly=false){
  const typed=norm(p.input.value)
  if(!typed||!entries)return []
  const q=typed.replace(/^(pho|duong) /,'')
  const exact=entries.filter(e=>e.key===typed||e.key===q)
  return exactOnly||exact.length?exact:entries.filter(e=>e.key.includes(q)).slice(0,6)
 }
 function suggest(p){
  p.list.replaceChildren()
  const options=matches(p)
  for(const {name} of options){
   const places=roads[name]
   for(const [i,point] of places.entries()){
    if(!valid(point))continue
    const label=places.length>1?name+' · Nơi '+(i+1)+' · '+coordinates(point):name
    const button=el('button','',label)
    button.type='button'
    button.onclick=()=>choose(p,point,label)
    p.list.append(button)
   }
  }
  if(p.input.value.trim()&&entries)status.textContent=p.list.childElementCount?
   p.list.childElementCount+' gợi ý. Chọn đúng nơi theo tọa độ.':'Không thấy tên đường. Có thể chọn điểm trên bản đồ.'
 }
 async function loadRoads(){
  if(entries)return
  try{
   roads=await cityRoads()
   entries=Object.keys(roads).map(name=>({name,key:norm(name)}))
   for(const p of points)if(!p.point&&p.input.value)suggest(p)
  }catch{fail('Không tải được danh mục đường. Hãy thử lại.')}
 }
 for(const p of points){
  p.input.oninput=()=>{
   if(p===points[0])gps++
   p.point=null
   reset()
   suggest(p)
  }
  p.input.onkeydown=e=>{
   if(e.key==='ArrowDown'&&p.list.firstChild){e.preventDefault();p.list.firstChild.focus()}
   if(e.key==='Escape'){e.preventDefault();p.list.replaceChildren()}
  }
  p.pick.onclick=()=>pick(picking===p?null:p)
 }
 map.on('click',({latlng})=>{
  if(picking)choose(picking,[latlng.lng,latlng.lat])
 })
 $('map').addEventListener('keydown',e=>{
  if(!picking)return
  if(e.key==='Enter'){
   e.preventDefault()
   const {lng,lat}=map.getCenter()
   choose(picking,[lng,lat])
  }
  if(e.key==='Escape'){picking.pick.focus();pick(null)}
 })
 $('useGPS').onclick=()=>{
  const id=++gps
  status.textContent='Đang lấy vị trí…'
  const error=()=>{if(gps===id)status.textContent='Không lấy được vị trí. Thử lại bằng nút vị trí hoặc chọn trên bản đồ.'}
  if(!navigator.geolocation)return error()
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(gps===id)choose(points[0],[coords.longitude,coords.latitude])
  },error,{timeout:8000})
 }
 function parse(data){
  if(data?.code==='NoRoute'||data?.code==='NoSegment'||data?.code==='Ok'&&data.routes?.length===0)
   throw Error('Không tìm thấy tuyến ô tô giữa hai điểm. Hãy chọn điểm gần đường hơn.')
  if(data?.code!=='Ok'||!Array.isArray(data.routes))throw Error('OSRM không trả được tuyến. Hãy thử lại.')
  return data.routes.map(r=>{
   const xy=r?.geometry?.coordinates
   if(!r||![r.distance,r.duration].every(n=>Number.isFinite(n)&&n>=0)||r.geometry?.type!=='LineString'||
      !Array.isArray(xy)||xy.length<2||!xy.every(valid)||!Array.isArray(r.legs)||!r.legs.length||
      !r.legs.every(l=>Array.isArray(l?.steps)&&l.steps.every(s=>s&&typeof s==='object'&&(s.name==null||typeof s.name==='string'))))
    throw Error('Dữ liệu tuyến từ OSRM không hợp lệ.')
   const names=new Set(r.legs.flatMap(l=>l.steps.map(s=>roadName((s.name||'').trim()))).filter(Boolean))
   return {distance:r.distance,duration:r.duration,coords:xy.map(pos),names}
  })
 }
 function selectRoute(index){
  paths.forEach((path,i)=>{
   const on=i===index
   path.setStyle({color:on?'#0a5f99':'#596979',weight:on?6:4,dashArray:on?null:'9 7'})
   results.children[i].firstChild.setAttribute('aria-pressed',on)
  })
  paths[index].bringToFront()
  fit()
 }
 function show(routes,history){
  const recorded=new Map(Object.keys(history).map(name=>[roadName(name),name]))
  paths=routes.map((r,i)=>{
   const card=el('article'),button=el('button','routeChoice')
   button.append(el('strong','','Tuyến '+(i+1)),el('span','',fmt(r.distance/1000)+' km · '+fmt(r.duration/60)+' phút'))
   button.onclick=()=>selectRoute(i)
   card.append(button,el('p','','Ô tô · Chưa tính kẹt xe'))
   const matches=[...r.names].filter(n=>recorded.has(n))
   if(!matches.length)card.append(el('p','','Chưa có ghi nhận ngập trên các đường của tuyến này. '+noHistory))
   else{
    card.append(el('p','','Từng có ghi nhận trên đường này, có thể ở đoạn khác.'))
    for(const n of matches){
     const name=recorded.get(n),places=roads[n]||[]
     const info=el('button','streetReport',name+' · '+history[name].count+' ngày ghi nhận, gần nhất '+displayDate(history[name].latest))
     info.onclick=()=>sources(-1,name)
     card.append(info)
     if(places.length>1&&!placeOf(n,places))card.append(el('p','',name+' · có thể là đường cùng tên ở nơi khác.'))
    }
   }
   results.append(card)
   return L.polyline(r.coords,{interactive:false})
  })
  draw()
  selectRoute(0)
  status.textContent='OSRM · '+routes.length+' tuyến ô tô'
  status.scrollIntoView({block:'start'})
 }
 async function destinationWeather(current,point,forecast){
  weatherBox.textContent='Đang tải thời tiết điểm đến…'
  const w=await forecast
  if(request!==current)return
  if(!w){
   const retry=el('button','','Thử lại thời tiết')
   retry.onclick=()=>destinationWeather(current,point,browserWeather(...pos(point)).catch(()=>null))
   weatherBox.replaceChildren(el('p','','Chưa lấy được thời tiết điểm đến.'),retry)
   return
  }
  const next=w.hours.find(h=>h[1]>0)
  weatherBox.replaceChildren(el('strong','','Mưa hiện tại ở điểm đến · '+fmt(w.rain)+' mm'),
   el('p','',next?'Giờ mưa kế tiếp: '+viTime(next[0]):'Chưa dự báo mưa trong 48 giờ'),
   el('p','','Open-Meteo · Dự báo mô hình'))
 }
 async function search(){
  if(submit.disabled)return
  reset()
  const current=request=new AbortController()
  const signal=AbortSignal.any([current.signal,AbortSignal.timeout(10000)])
  submit.disabled=true
  if(!entries){
   await loadRoads()
   if(current!==request||!entries)return
  }
  for(const p of points){
   if(p.point)continue
   const options=matches(p,true),name=options[0]?.name
   if(options.length!==1||roads[name].length!==1||!valid(roads[name][0])){
    suggest(p)
    fail('Chọn '+p.letter+' từ danh sách gợi ý hoặc trên bản đồ. Nếu trùng tên, hãy chọn đúng nơi.')
    p.input.focus()
    return
   }
   p.point=roads[name][0]
   p.input.value=name
   p.list.replaceChildren()
  }
  const [a,b]=points.map(p=>p.point)
  draw()
  if(a[0]===b[0]&&a[1]===b[1]){fail('Điểm đi và điểm đến trùng nhau. Hãy đổi một điểm.');return}
  status.textContent='Đang tìm tuyến…'
  const url='https://router.project-osrm.org/route/v1/driving/'+a.join(',')+';'+b.join(',')+'?alternatives=true&steps=true&overview=full&geometries=geojson'
  const forecast=browserWeather(...pos(b),signal).catch(()=>null)
  try{
   const [response,history]=await Promise.race([
    Promise.all([fetch(url,{signal,cache:'no-store'}),roadHistory().catch(()=>null)]),
    new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
   ])
   if(!history)throw Error('Không tải được lịch sử ngập. Hãy thử lại.')
   const data=await response.json().catch(()=>null)
   if(!response.ok&&!['NoRoute','NoSegment'].includes(data?.code))throw Error('OSRM tạm thời không khả dụng. Hãy thử lại.')
   const routes=parse(data)
   if(request!==current)return
   show(routes,history)
   submit.disabled=false
   await destinationWeather(current,b,forecast)
  }catch(e){
   if(request!==current)return
   if(signal.aborted)fail('Hết thời gian chờ 10 giây. Hãy thử lại.')
   else if(e instanceof TypeError)fail('Lỗi mạng khi tìm tuyến. Kiểm tra kết nối rồi thử lại.')
   else fail(e.message)
  }
 }
 form.onsubmit=e=>{e.preventDefault();search()}
 mode.onchange=()=>view('routes')
 function sync(routing){
  mode.hidden=!routing
  const on=routing&&mode.value==='city'
  $('planner').hidden=!on
  document.body.classList.toggle('cityRouting',on)
  if(on){
   play(false)
   loadRoads()
   layer.addTo(map)
  }else{
   gps++
   if(submit.disabled)reset()
   pick(null)
   layer.remove()
  }
 }
 return {get active(){return !$('planner').hidden},fit,sync}
})()
