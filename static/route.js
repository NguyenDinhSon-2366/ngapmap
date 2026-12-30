const planner=(()=>{
 const mode=$('routeMode'),form=$('cityForm'),submit=$('findRoute'),saveBtn=$('saveRouteBtn'),gmapsLink=$('openGmaps'),swapBtn=$('swapRoute')
 const status=$('routeStatus'),weatherBox=$('routeWeather'),histStatus=$('routeHistoryStatus'),results=$('cityResults'),savedBox=$('savedRoutes')
 const SAVED_KEY='ngapmap_saved_routes_v1'
 const points=['origin','destinationRoad'].map((id,i)=>({
  input:$(id),list:$(id+'List'),pick:$(i?'pickB':'pickA'),letter:i?'B':'A',point:null
 }))
 const layer=L.featureGroup(),routeHistLayer=L.layerGroup(),area=L.latLngBounds(city)
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&area.contains(pos(p))
 const coordinates=p=>pos(p).map(v=>v.toFixed(5)).join(', ')
 let roads,entries,picking,request,gps=0,paths=[],lastRoutes=null,lastHistory=null
 function syncPointActions(){
  const ready=!!(points[0].point&&points[1].point)
  saveBtn.hidden=!ready
  gmapsLink.hidden=!ready
  if(ready){
   const a=pos(points[0].point),b=pos(points[1].point)
   gmapsLink.href='https://www.google.com/maps/dir/?api=1&origin='+a[0].toFixed(5)+','+a[1].toFixed(5)+'&destination='+b[0].toFixed(5)+','+b[1].toFixed(5)+'&travelmode=two-wheeler'
  }else gmapsLink.removeAttribute('href')
 }
 function readSaved(){
  try{
   const raw=readStorage('localStorage',SAVED_KEY)
   if(!raw)return []
   const arr=JSON.parse(raw)
   if(!Array.isArray(arr))return []
   return arr.filter(x=>x&&x.a&&x.b&&valid(x.a.point)&&valid(x.b.point)).slice(0,2)
  }catch{return []}
 }
 function writeSaved(items){
  return writeStorage('localStorage',SAVED_KEY,JSON.stringify(items.slice(0,2)))
 }
 function renderSaved(){
  const items=readSaved()
  savedBox.replaceChildren()
  savedBox.hidden=!items.length
  if(!items.length)return
  savedBox.append(el('span','saved-label','Tuyến quen (trên máy):'))
  items.forEach((item,idx)=>{
   const row=el('div','saved-chip')
   const go=el('button','saved-load',item.a.name+' → '+item.b.name)
   go.type='button'
   go.onclick=()=>{
    choose(points[0],item.a.point,item.a.name,true)
    choose(points[1],item.b.point,item.b.name,true)
    status.textContent='Đã điền tuyến quen. Bấm Tìm tuyến ô tô để tải đường mới.'
   }
   const del=el('button','saved-del','×')
   del.type='button'
   del.setAttribute('aria-label','Xóa tuyến quen '+(idx+1))
   del.onclick=()=>{
    const next=readSaved()
    next.splice(idx,1)
    if(!writeSaved(next)){
     status.textContent='Trình duyệt đang chặn lưu cục bộ. Không xóa được tuyến quen.'
     return
    }
    renderSaved()
   }
   row.append(go,del)
   savedBox.append(row)
  })
 }
 function saveCurrent(){
  const [a,b]=points
  if(!a.point||!b.point)return
  const entry={a:{name:a.input.value.trim()||coordinates(a.point),point:a.point},b:{name:b.input.value.trim()||coordinates(b.point),point:b.point}}
  const sig=x=>x.a.point.map(v=>v.toFixed(4)).join(',')+'|'+x.b.point.map(v=>v.toFixed(4)).join(',')
  const rest=readSaved().filter(x=>sig(x)!==sig(entry))
  const ok=writeSaved([entry,...rest].slice(0,2))
  if(!ok){
   status.textContent='Trình duyệt đang chặn lưu cục bộ. Không lưu được tuyến quen.'
   return
  }
  renderSaved()
  status.textContent='Đã lưu tuyến quen trên trình duyệt này.'
 }
 saveBtn.onclick=saveCurrent
 swapBtn.onclick=()=>{
  gps++
  const [a,b]=points
  const pA=a.point,vA=a.input.value
  a.point=b.point;a.input.value=b.input.value
  b.point=pA;b.input.value=vA
  a.list.replaceChildren();b.list.replaceChildren()
  reset()
  fit()
  syncPointActions()
  status.textContent='Đã đảo điểm đi và điểm đến.'
 }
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
 function setSubmitText(label){
  const span=submit.querySelector('span')
  if(span)span.textContent=label
  else submit.lastChild.textContent=label
 }
 function reset(){
  if(request)request.abort()
  request=null
  paths=[]
  lastRoutes=null
  lastHistory=null
  routeHistLayer.clearLayers()
  submit.disabled=false
  setSubmitText('Tìm tuyến ô tô')
  syncPointActions()
  status.textContent=''
  weatherBox.replaceChildren()
  histStatus.replaceChildren()
  results.replaceChildren()
  pick(null)
  draw()
 }
 function fail(text){
  submit.disabled=false
  status.textContent=text
  setSubmitText('Thử lại')
  status.scrollIntoView({block:'nearest'})
 }
 function choose(p,point,name,fromPick=false){
  if(!valid(point)){fail('Điểm nằm ngoài phạm vi bản đồ Hà Nội.');return}
  if(p===points[0])gps++
  p.input.value=name||coordinates(point)
  p.point=point
  p.list.replaceChildren()
  reset()
  fit()
  status.textContent='Đã chọn '+p.letter+' · '+p.input.value
  syncPointActions()
  if(!fromPick)p.input.blur()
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
    const label=places.length>1?name+' · Nơi '+(i+1)+' · '+nearArea(pos(point))+' · '+coordinates(point):name
    const button=el('button','',label)
    button.type='button'
    button.onclick=()=>choose(p,point,label,true)
    p.list.append(button)
   }
  }
  if(p.input.value.trim()&&entries)status.textContent=p.list.childElementCount?
   p.list.childElementCount+' gợi ý. Chọn đúng nơi theo tọa độ.':'Không thấy tên đường. Có thể chọn điểm trên bản đồ.'
 }
 async function loadRoads(fromSearch=false){
  if(entries)return
  try{
   roads=await cityRoads()
   entries=Object.keys(roads).map(name=>({name,key:norm(name)}))
   for(const p of points)if(!p.point&&p.input.value)suggest(p)
   if(lastRoutes&&lastHistory)updateHistoryInPlace(lastRoutes,lastHistory)
  }catch{
   if(fromSearch)fail('Không tải được danh mục đường. Hãy thử lại.')
   else if(!lastRoutes)status.textContent='Chưa tải được danh mục tên đường. Vẫn có thể chọn điểm trên bản đồ hoặc dùng GPS.'
  }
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
  if(picking)choose(picking,[latlng.lng,latlng.lat],'',true)
 })
 $('map').addEventListener('keydown',e=>{
  if(!picking)return
  if(e.key==='Enter'){
   e.preventDefault()
   const {lng,lat}=map.getCenter()
   choose(picking,[lng,lat],'',true)
  }
  if(e.key==='Escape'){picking.pick.focus();pick(null)}
 })
 $('useGPS').onclick=()=>{
  const id=++gps
  status.textContent='Đang lấy vị trí…'
  const error=()=>{
   if(gps!==id)return
   const btn=el('button','ghost-btn','Chọn điểm đi trên bản đồ')
   btn.type='button'
   btn.onclick=()=>pick(points[0])
   status.textContent='Không lấy được vị trí. '
   status.append(btn)
  }
  if(!navigator.geolocation)return error()
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(gps===id)choose(points[0],[coords.longitude,coords.latitude],'',true)
  },error,{timeout:8000})
 }
 function parse(data){
  if(data&&(data.code==='NoRoute'||data.code==='NoSegment'||(data.code==='Ok'&&data.routes&&data.routes.length===0)))
   throw Error('Không tìm thấy tuyến ô tô giữa hai điểm. Hãy chọn điểm gần đường hơn.')
  if(!data||data.code!=='Ok'||!Array.isArray(data.routes))throw Error('OSRM không trả được tuyến. Hãy thử lại.')
  return data.routes.map(r=>{
   const xy=r&&r.geometry&&r.geometry.coordinates
   if(!r||![r.distance,r.duration].every(n=>Number.isFinite(n)&&n>=0)||!r.geometry||r.geometry.type!=='LineString'||
      !Array.isArray(xy)||xy.length<2||!xy.every(valid)||!Array.isArray(r.legs)||!r.legs.length||
      !r.legs.every(l=>Array.isArray(l&&l.steps)&&l.steps.every(s=>s&&typeof s==='object'&&(s.name==null||typeof s.name==='string'))))
    throw Error('Dữ liệu tuyến từ OSRM không hợp lệ.')
   const names=new Set(r.legs.flatMap(l=>l.steps.map(s=>roadName((s.name||'').trim()))).filter(Boolean))
   return {distance:r.distance,duration:r.duration,coords:xy.map(pos),names}
  })
 }
 function drawRouteHistoryPins(route,history){
  routeHistLayer.clearLayers()
  if(!route||!history||!roads)return
  const recorded=new Map(Object.keys(history).map(name=>[norm(roadName(name)),name]))
  const seen=new Set()
  for(const raw of route.names){
   const k=norm(raw)
   if(seen.has(k)||!recorded.has(k))continue
   seen.add(k)
   const name=recorded.get(k),places=roads[name]||roads[roadName(name)]||[]
   if(places.length!==1)continue
   const pt=places[0]
   if(!valid(pt))continue
   const icon=L.divIcon({html:el('i'),className:'route-past-pin',iconSize:[44,44]})
   const marker=L.marker(pos(pt),{icon,title:name+' · '+reportDays(history[name])+' · '+approximate,zIndexOffset:-800}).addTo(routeHistLayer)
   marker.on('click',()=>sources(-1,name))
   marker.on('add',()=>{
    const elNode=marker.getElement()
    if(elNode)elNode.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sources(-1,name)}}
   })
  }
 }
 function selectRoute(index){
  paths.forEach((path,i)=>{
   const on=i===index
   path.setStyle({color:on?'#0a5f99':'#596979',weight:on?6:4,dashArray:on?null:'9 7'})
   const card=results.children[i]
   if(card){
    card.classList.toggle('selected',on)
    if(card.firstChild)card.firstChild.setAttribute('aria-pressed',on)
   }
  })
  if(paths[index])paths[index].bringToFront()
  if(lastRoutes&&lastRoutes[index])drawRouteHistoryPins(lastRoutes[index],lastHistory)
  fit()
 }
 function renderHistoryNote(box,r,history,loading=false){
  box.replaceChildren()
  if(loading){
   box.append(el('p','meta-line','Đang kiểm tra lịch sử ngập trên các đường của tuyến này…'))
   return
  }
  if(!history){
   box.append(el('p','warn-note','Chưa kiểm tra được lịch sử ngập trên các đường của tuyến này.'))
   return
  }
  const recorded=new Map(Object.keys(history).map(name=>[norm(roadName(name)),name]))
  const matches=[],seen=new Set()
  for(const n of r.names){
   const k=norm(n)
   if(seen.has(k)||!recorded.has(k))continue
   seen.add(k)
   matches.push([n,recorded.get(k)])
  }
  if(!matches.length){
   box.append(el('p','','Chưa có ghi nhận ngập trên các đường của tuyến này. '+noHistory))
   return
  }
  box.append(el('p','','Lịch sử theo tên đường (có thể ở đoạn khác):'))
  for(const [n,name] of matches){
   const bare=roadName(name),places=(roads&&(roads[name]||roads[bare]||roads[n]))||[]
   const info=el('button','streetReport',name+' · '+history[name].count+' ngày ghi nhận, gần nhất '+displayDate(history[name].latest))
   info.type='button'
   info.onclick=()=>sources(-1,name)
   box.append(info)
   if(places.length>1&&!placeOf(bare,places))box.append(el('p','',name+' · có thể là đường cùng tên ở nơi khác.'))
  }
 }
 function renderHistStatus(routes,history,historyLoading=false){
  histStatus.replaceChildren()
  if(historyLoading){
   histStatus.append(el('span','','Đang kiểm tra lịch sử tuyến…'))
  }else if(!history){
   const retry=el('button','ghost-btn','Thử lại lịch sử')
   retry.type='button'
   retry.onclick=async()=>{
    retry.disabled=true
    try{
     const h=await roadHistory()
     if(lastRoutes===routes)updateHistoryInPlace(routes,h)
    }catch{
     if(lastRoutes!==routes||!histStatus.firstChild)return
     retry.disabled=false
     histStatus.firstChild.textContent='Vẫn chưa tải được lịch sử tuyến. '
    }
   }
   histStatus.append(el('span','','Chưa kiểm tra được lịch sử tuyến. '),retry)
  }
 }
 function updateHistoryInPlace(routes,history){
  if(lastRoutes!==routes)return
  lastHistory=history
  renderHistStatus(routes,history,false)
  routes.forEach((r,i)=>{
   const box=results.children[i]&&results.children[i].querySelector('.route-hist')
   if(box)renderHistoryNote(box,r,history,false)
  })
  const active=getActiveIndex()
  if(routes[active])drawRouteHistoryPins(routes[active],history)
 }
 function show(routes,history,activeIndex=0,historyLoading=false){
  lastRoutes=routes
  lastHistory=history
  results.replaceChildren()
  renderHistStatus(routes,history,historyLoading)
  paths=routes.map((r,i)=>{
   const card=el('article'),button=el('button','routeChoice'),histBox=el('div','route-hist')
   button.type='button'
   button.append(el('strong','','Tuyến '+(i+1)),el('span','',fmt(r.distance/1000)+' km · '+fmt(r.duration/60)+' phút'))
   button.onclick=()=>selectRoute(i)
   card.append(button,el('p','','Ô tô · Chưa tính kẹt xe'),histBox)
   renderHistoryNote(histBox,r,history,historyLoading)
   results.append(card)
   return L.polyline(r.coords,{interactive:false})
  })
  draw()
  selectRoute(Math.min(activeIndex,routes.length-1))
  syncPointActions()
  status.textContent='OSRM · '+routes.length+' tuyến ô tô'
  status.scrollIntoView({block:'nearest'})
 }
 function getActiveIndex(){
  for(let i=0;i<results.children.length;i++){
   const btn=results.children[i].firstChild
   if(btn&&btn.getAttribute('aria-pressed')==='true')return i
  }
  return 0
 }
 async function destinationWeather(current,point,forecast){
  weatherBox.textContent='Đang tải mưa mô hình tại điểm đến…'
  const w=await forecast
  if(request!==current)return
  if(!w){
   const retry=el('button','ghost-btn','Thử lại thời tiết')
   retry.type='button'
   retry.onclick=()=>destinationWeather(current,point,browserWeather(...pos(point),undefined,true).catch(()=>null))
   weatherBox.replaceChildren(el('p','','Chưa lấy được thời tiết điểm đến. Vẫn có thể xem và đổi tuyến.'),retry)
   return
  }
  const [rainText]=rainIntensity(w.totals[0],w.quarter)
  const nowIso=nowHanoiIso()
  const future=w.hours.filter(h=>h[0]>nowIso)
  const next=future.find(h=>h[1]>0)
  const nextText=!future.length?'Bản lưu cũ — không còn mốc dự báo cho giờ tới':
   next?'Dự báo giờ mưa kế tiếp: '+viTime(next[0])+' (~'+fmt(next[1])+' mm)':'Chưa dự báo mưa trong '+future.length+' giờ tới'
  const head='Mưa mô hình tại B · '+viTime(w.time)+(w.old||!future.length?' (Dữ liệu cũ)':'')
  weatherBox.replaceChildren(
   el('strong','',head),
   el('p','','Hiện tại: '+fmt(w.rain)+' mm · 15p: '+fmt(w.quarter)+' mm · 1h: '+fmt(w.totals[0])+' mm ('+rainText+')'),
   el('p','',nextText),
   el('p','','Open-Meteo · Không có số đo ngập tại mặt đường')
  )
 }
 async function search(){
  if(submit.disabled)return
  reset()
  const current=request=new AbortController()
  submit.disabled=true
  if((!points[0].point||!points[1].point)&&!entries){
   await loadRoads(true)
   if(current!==request||!entries)return
  }
  for(const p of points){
   if(p.point)continue
   const options=matches(p,true),name=options[0]&&options[0].name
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
  syncPointActions()
  if(a[0]===b[0]&&a[1]===b[1]){fail('Điểm đi và điểm đến trùng nhau. Hãy đổi một điểm.');return}
  status.textContent='Đang tìm tuyến…'
  const t=makeTimeoutSignal(10000,current.signal)
  const url='https://router.project-osrm.org/route/v1/driving/'+a.join(',')+';'+b.join(',')+'?alternatives=true&steps=true&overview=full&geometries=geojson'
  const forecast=browserWeather(...pos(b),t.signal,true).catch(()=>null)
  const historyPromise=roadHistory().catch(()=>null)
  try{
   const response=await fetch(url,{signal:t.signal,cache:'no-store'})
   const data=await response.json().catch(()=>null)
   if(!response.ok&&!['NoRoute','NoSegment'].includes(data&&data.code))throw Error('OSRM tạm thời không khả dụng. Hãy thử lại.')
   const routes=parse(data)
   if(request!==current)return
   show(routes,null,0,true)
   submit.disabled=false
   setSubmitText('Tìm tuyến ô tô')
   historyPromise.then(h=>{if(request===current&&lastRoutes===routes)updateHistoryInPlace(routes,h)})
   await destinationWeather(current,b,forecast)
  }catch(e){
   if(request!==current)return
   if(t.isTimeout())fail('Hết thời gian chờ 10 giây. Hãy thử lại.')
   else if(e instanceof TypeError)fail('Lỗi mạng khi tìm tuyến. Kiểm tra kết nối rồi thử lại.')
   else fail(e.message)
  }finally{t.clear()}
 }
 form.onsubmit=e=>{e.preventDefault();search()}
 mode.onchange=()=>view('routes')
 function setDestination(point,name){
  choose(points[1],point,name,true)
 }
 function sync(routing){
  mode.hidden=!routing||live
  if(live)mode.value='city'
  const on=routing&&(live||mode.value==='city')
  $('planner').hidden=!on
  document.body.classList.toggle('cityRouting',on)
  if(on){
   play(false)
   renderSaved()
   loadRoads()
   layer.addTo(map)
   routeHistLayer.addTo(map)
   syncPointActions()
  }else{
   gps++
   if(submit.disabled)reset()
   pick(null)
   layer.remove()
   routeHistLayer.remove()
  }
 }
 return {get active(){return !$('planner').hidden},fit,sync,setDestination,getState:()=>({a:points[0].point,b:points[1].point})}
})()
