const fmt=n=>n==null?'—':n.toLocaleString('vi-VN',{maximumFractionDigits:1})
const icons={
 reset:'M4 5v6h6M4 11a8 8 0 1 1 2 7',next:'M9 5l7 7-7 7',
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16M15 5v16',
 route:'M7 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 6a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0M7 18h10a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h10',
 chart:'M3 3v18h18M8 16v-5M13 16V5M18 16V9',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v4M12 18v4M2 12h4M18 12h4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 drop:'M12 2Q5 11 5 15a7 7 0 0 0 14 0Q19 11 12 2Z',
 wave:'M2 9q3-3 6 0t7 0 7 0M2 15q3-3 6 0t7 0 7 0',
 info:'M12 16v-4M12 8h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 check:'M20 6L9 17l-5-5',play:'M7 4v16l13-8z',pause:'M6 4h4v16H6zM14 4h4v16h-4z'
}
function icon(type){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const path=document.createElementNS(svg.namespaceURI,'path')
 for(const [k,v] of Object.entries({width:19,height:19,viewBox:'0 0 24 24',fill:['play','pause'].includes(type)?'currentColor':'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(k,v)
 path.setAttribute('d',icons[type]);svg.append(path);return svg
}
document.querySelectorAll('[data-icon]').forEach(el=>el.prepend(icon(el.dataset.icon)))
function el(tag,cls='',text=''){
 const node=document.createElement(tag);node.className=cls;node.textContent=text;return node
}
let resultError='',resultsLoaded=false,cfg,results=[],replay=null,data=null,roomState=null,roomPoll=null
const waterLabels={chua_ro:'Chưa rõ',duoi_mat_ca:'Dưới mắt cá',den_mat_ca:'Đến mắt cá',tren_mat_ca:'Trên mắt cá'}
let tab=readStorage('sessionStorage','tab')||'map',selected=null
let request=0,controller=null,playing=false,speed=1,clock=0,previous=0,story=null,report=null
const mobile=matchMedia('(max-width:920px)')
const uid=randomHex
const session=(()=>{
 const s=readStorage('sessionStorage','session')
 if(s)return s
 const next=uid();writeStorage('sessionStorage','session',next);return next
})()
const device=(()=>{
 const d=readStorage('localStorage','device')
 if(d)return d
 const next=uid();writeStorage('localStorage','device',next);return next
})()
let live=readStorage('sessionStorage','live')!=='false'
$('home').onclick=()=>{
 if(!planner.active){
  gpsRequest++
  streetReq++
  selectedStreet=null
  if(streetPin){streetPin.remove();streetPin=null}
  if(weatherTarget)selectWeather(null,undefined,true)
  else if(live&&tab==='map')weather(true)
 }
 center()
}
$('plus').onclick=()=>map.zoomIn(.5)
$('minus').onclick=()=>map.zoomOut(.5)
function initMap(){
 if(markers.length)return
 center()
 if(!$('roads')){
  const cvs=el('canvas')
  cvs.id='roads'
  cvs.setAttribute('aria-hidden','true')
  $('map').prepend(cvs)
 }
 cfg.locations.forEach((p,i)=>{
  const body=el('div'),label=el('div','pin',shortNames[i]+' '),value=el('b')
  label.append(value);body.append(el('span','dot',(i+1)+' '),label)
  const marker=L.marker([+p.vi_do,+p.kinh_do],{icon:L.divIcon({html:body,className:'zone-pin',iconSize:[44,44]}),title:p.ten})
  marker.addTo(map).on('click',()=>sources(i))
  const target=marker.getElement()
  if(target)target.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sources(i)}}
  markers.push({body,value,target,marker})
 })
 cfg.records.forEach((p,i)=>{
  const flooded=p.loai==='ngap'
  const marker=L.marker([+p.vi_do,+p.kinh_do],{icon:L.divIcon({html:el('i'),className:'record '+p.loai,iconSize:[44,44]}),zIndexOffset:-1000,
   title:p.ten+' · '+(flooded?'Từng ngập':'Từng được cảnh báo')+' · Chưa có điểm theo dõi'})
  marker.addTo(map).on('click',()=>sources(cfg.locations.length+i))
  const target=marker.getElement()
  if(target)target.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sources(cfg.locations.length+i)}}
 })
 spread()
 if(!navigator.onLine&&map.getBounds().intersects(L.latLngBounds(bounds)))ensureBackground()
}
function drawMap(){
 if(!markers.length)return
 if(!data){
  lines.clearLayers();lineKey=''
  return
 }
 data.zones.forEach((z,i)=>{
  const {body,value,target}=markers[i]
  const wet=z.state==='Đang ngập'
  body.className=live?'l-1':wet?'wet':'l'+z.risk
  value.textContent=live?'Lịch sử':(wet?'Ngập':cfg.levels[z.risk]??'Chưa rõ')+' · '+fmt(z.depth)+' cm'
  if(target)target.setAttribute('aria-label',body.textContent+' · '+z.name+(i===5?' · Nguồn chưa chắc chắn':''))
 })
 const active=selected??data.best
 const showRoutes=!live&&!planner.active&&(tab==='routes'||(story&&story.index>=2))
 const key=String(showRoutes)+replay.destination+data.best+active+data.routes.map(r=>r.blocked?2:+r.high).join('')
 if(lineKey===key)return
 lines.clearLayers();lineKey=key
 if(!showRoutes)return
 for(const i of data.routes.map((_,i)=>i).sort((a,b)=>Number(a===active)-Number(b===active))){
  const points=replay.paths[i].map(pos)
  L.polyline(points,{weight:10,color:'white',opacity:.95,interactive:false}).addTo(lines)
  const {blocked,high}=data.routes[i]
  L.polyline(points,{weight:i===active?7:5,color:blocked?'#7d1738':i===data.best?(high?'#b35f00':'#0a76ba'):'#5a6f82',
    dashArray:blocked?'4 7':i===data.best?null:'10 8',interactive:false}).addTo(lines)
 }
 for(const [point,text] of [[replay.paths[0][0],'A'],[lastItem(replay.paths[0]),'B']]){
  L.marker(pos(point),{interactive:false,keyboard:false,icon:L.divIcon({className:'',html:el('b','end',text),iconSize:[30,30]})}).addTo(lines)
 }
}
function syncHandleControls(){
 const target=planner.active?'planner':(live&&tab==='map')?'weather':'details'
 $('handle').setAttribute('aria-controls',target)
}
function expand(on){
 $('panel').classList.toggle('open',on)
 $('geo').classList.toggle('sheet-open',on)
 $('handle').setAttribute('aria-expanded',on)
 $('handle').setAttribute('aria-label',on?'Thu gọn bảng thông tin':'Mở bảng thông tin')
 syncHandleControls()
 $('panel').scrollTop=0
}
let startY,dragged
$('handle').onpointerdown=e=>{startY=e.clientY;dragged=false;e.currentTarget.setPointerCapture(e.pointerId)}
$('handle').onpointerup=e=>{
 if(Math.abs(e.clientY-startY)>20){dragged=true;expand(e.clientY<startY)}
}
$('handle').onclick=e=>{if(!dragged||!e.detail)expand(!$('panel').classList.contains('open'));dragged=false}
function select(i){
 if(story||!data)return
 selected=i
 if(tab==='map'){
  map.panTo(pos([data.zones[i].x,data.zones[i].y]),{animate:false})
  expand(true)
 }else if(mobile.matches)expand(false)
 render()
 if(tab==='map'&&$('cards').children[i])$('cards').children[i].scrollIntoView({block:'nearest'})
}
function message(key,text,retry){
 $('msg-'+key)?.remove()
 if(!text)return
 const box=el('div','',text);box.id='msg-'+key
 if(retry){
  const button=el('button','','Thử lại')
  button.onclick=retry;box.append(button)
 }else if(key!=='load')setTimeout(()=>box.remove(),3500)
 $('messages').append(box)
}
async function get(url,options){
 const response=await fetch(url,options)
 if(!response.ok)throw Error(String(response.status))
 return response.json()
}
function failure(e){
 return e instanceof TypeError||!navigator.onLine?'Mất kết nối. Kiểm tra mạng và máy chủ.':'Máy chủ gặp lỗi. Hãy thử lại.'
}
const activeSession=()=>roomState&&roomState.inRoom?roomState.session:session
function stopRoomPoll(){
 if(roomPoll){clearInterval(roomPoll);roomPoll=null}
}
function startRoomPoll(){
 stopRoomPoll()
 if(!cfg||!cfg.reportsEnabled||!roomState||!roomState.inRoom)return
 roomPoll=setInterval(()=>{
  if(document.hidden||playing||controller||report?.busy||story||live||!roomState||!roomState.inRoom)return
  if(replay&&data)load(replay.scenario,replay.seed,data.minute,false,true)
  refreshRoom(true)
 },5000)
}
function renderRoom(){
 const show=Boolean(cfg&&cfg.reportsEnabled)
 $('roomPanel').hidden=!show
 $('voteLevelWrap').hidden=!(show&&!live)
 if(!show){stopRoomPoll();return}
 const inRoom=Boolean(roomState&&roomState.inRoom)
 $('roomIdle').hidden=inRoom
 $('roomActive').hidden=!inRoom
 $('roomBadge').textContent=inRoom?roomState.memberCount+'/'+roomState.maxMembers+' thiết bị':'Chưa vào phòng'
 if(!inRoom){
  $('roomInviteRow').hidden=true
  stopRoomPoll()
  return
 }
 const expires=new Date(roomState.roomExpiresAt*1000).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})
 $('roomSummary').textContent='Phòng '+roomState.roomId+' · '+roomState.memberCount+' mã thiết bị trong phòng thử · Bạn: '+roomState.memberDevice+' · Kịch bản '+roomState.scenario+' · seed '+roomState.seed+' · hết hạn '+expires
 if(roomState.inviteCode){
  $('roomInviteCode').textContent=roomState.inviteCode
  $('roomInviteRow').hidden=false
 }else{
  $('roomInviteRow').hidden=true
 }
 startRoomPoll()
}
async function refreshRoom(silent=false){
 if(!cfg||!cfg.reportsEnabled)return
 try{
  roomState=await get('/api/rooms/current')
  renderRoom()
 }catch(e){
  if(!silent)$('roomStatus').textContent='Chưa kiểm tra được phòng thử. '+failure(e)
 }
}
async function createRoom(){
 if(!cfg||!cfg.reportsEnabled)return
 $('roomStatus').textContent='Đang tạo phòng thử…'
 try{
  const body={scenario:replay?replay.scenario:cfg.storyScenario,seed:replay?replay.seed:cfg.storySeed,minute:data?data.minute:cfg.minute}
  roomState=await get('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  $('roomStatus').textContent='Đã tạo phòng thử. Gửi mã mời cho người cùng kiểm thử.'
  renderRoom()
  await load(roomState.scenario,roomState.seed,roomState.minute)
 }catch(e){
  $('roomStatus').textContent='Chưa tạo được phòng thử. '+failure(e)
 }
}
async function joinRoom(e){
 e.preventDefault()
 if(!cfg||!cfg.reportsEnabled)return
 const inviteCode=$('roomCodeInput').value.trim()
 if(!inviteCode){$('roomStatus').textContent='Hãy nhập mã mời phòng thử.';return}
 $('roomStatus').textContent='Đang vào phòng thử…'
 try{
  roomState=await get('/api/rooms/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({inviteCode})})
  $('roomCodeInput').value=''
  $('roomStatus').textContent='Đã vào phòng thử.'
  renderRoom()
  live=false;syncMode()
  await load(roomState.scenario,roomState.seed,roomState.minute)
 }catch(err){
  const code=err&&err.message
  $('roomStatus').textContent=code==='404'?'Mã mời không hợp lệ hoặc đã hết hạn.':code==='409'?'Phòng thử đã đầy (tối đa 10 thiết bị).':'Chưa vào được phòng thử. '+failure(err)
 }
}
async function leaveRoom(){
 if(!cfg||!cfg.reportsEnabled)return
 try{
  await get('/api/rooms/leave',{method:'POST'})
  roomState={inRoom:false}
  $('roomStatus').textContent='Đã rời phòng thử.'
  renderRoom()
  if(replay)await load(replay.scenario,replay.seed,data?data.minute:0)
 }catch(e){
  $('roomStatus').textContent='Chưa rời được phòng thử. '+failure(e)
 }
}
$('roomCreate').onclick=createRoom
$('roomJoinForm').onsubmit=joinRoom
$('roomLeave').onclick=leaveRoom
$('roomRefresh').onclick=()=>refreshRoom(false)
$('roomOpenMap').onclick=()=>{
 if(!roomState||!roomState.inRoom)return
 live=false;syncMode();view('map')
 load(roomState.scenario,roomState.seed,data?data.minute:roomState.minute)
}
$('roomCopy').onclick=async()=>{
 const code=$('roomInviteCode').textContent
 try{
  await navigator.clipboard.writeText(code)
  $('roomStatus').textContent='Đã sao chép mã mời.'
 }catch{
  $('roomStatus').textContent='Không sao chép tự động được, hãy chép thủ công mã: '+code
 }
}
let lastSend=0
async function send(i,flooded,retry=false){
 if(!cfg?.reportsEnabled||report?.busy||story||!replay||controller)return
 if(!retry){
  if(Date.now()-lastSend<650)return
  lastSend=Date.now()
  play(false)
  const level=flooded?($('voteLevel').value||'chua_ro'):null
  report={payload:{session:activeSession(),device,scenario:replay.scenario,seed:replay.seed,minute:data.minute,zone:i,flooded,...(level?{water_level:level}:{})}}
 }
 const current=report
 current.busy=true
 $('play').disabled=true
 message('report')
 render()
 try{
  await get('/api/reports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(current.payload)})
  if(report!==current)return
  report=null
  message('saved','Đã lưu phiếu thử '+(roomState&&roomState.inRoom?'trong phòng thử':'trong phiên')+' tại '+data.zones[i].name+' · phút '+current.payload.minute)
  await load(replay.scenario,replay.seed,data.minute)
 }catch(e){
  if(report!==current)return
  current.busy=false;$('play').disabled=false;render()
  const err=e&&e.message==='403'?'Chức năng gửi phiếu thử đang tắt hoặc bạn không thuộc phòng thử này.':failure(e)
  message('report','Chưa gửi được. '+err,e&&e.message==='403'?undefined:()=>send(i,flooded,true))
 }
}
function buildCards(){
 $('cards').replaceChildren()
 if(!data)return
 for(const [i,z] of (tab==='map'?data.zones:data.routes).entries()){
  if(tab==='map'){
   const card=$('zone').content.firstElementChild.cloneNode(true)
   card.querySelector('h2').textContent=(i+1)+'. '+z.name
   const actions=card.querySelector('.actions')
   if(!cfg.reportsEnabled){
    actions.hidden=true
   }else{
    actions.querySelectorAll('button').forEach((b,k)=>{
     b.id='vote'+i+(!k)
     b.textContent=k?'Đã rút (thử)':'Báo ngập (thử)'
     b.setAttribute('aria-label',b.textContent+' tại '+z.name)
     b.prepend(icon(k?'check':'wave'));b.onclick=()=>send(i,!k)
    })
   }
   const more=el('button','history',i===5?'Nguồn chưa chắc chắn':'Lịch sử và nguồn')
   more.onclick=()=>sources(i);card.querySelector('.reading').append(more)
   $('cards').append(card)
  }else{
   const button=el('button','route')
   button.id='route'+i
   const row=el('span','line')
   row.append(el('strong','',data.routes[i].name),el('span','badge'))
   button.append(row,el('span','details'),el('p'))
   button.onclick=()=>select(i);$('cards').append(button)
  }
 }
}
function renderZone(card,z,i){
 const node=sel=>card.querySelector(sel)
 const wet=z.state==='Đang ngập'
 card.className='zone l'+z.risk+(wet?' flooded':'')+(selected===i?' selected':'')
 node('.depth').textContent=fmt(z.depth)+' cm'
 node('.state').textContent=z.state
 node('.state').classList.toggle('wet',wet)
 node('.badge').hidden=wet
 node('.badge').textContent=z.risk<0?'Chưa rõ':'Nguy cơ '+cfg.levels[z.risk].toLowerCase()
 node('.trend').textContent=z.trend+' · '+(z.minute==null?'Chưa có số đo':'Cập nhật phút '+z.minute)
 const voteText=z.votes===1?'1 phiếu thử · 1/2 thiết bị':z.votes?(roomState&&roomState.inRoom?z.votes+' mã thiết bị trong phòng thử':z.votes+' phiếu thử'):''
 const levelText=z.waterLevels&&z.waterLevels.length?'Mức nước: '+z.waterLevels.map(k=>waterLabels[k]||k).join(', '):''
 node('.quality').textContent=[z.data!=='Bình thường'?z.data:'',z.low?'Tin cậy thấp':'',voteText,levelText].filter(Boolean).join(' · ')
 const scale=Math.max(cfg.flood*2,Math.ceil(z.depth/10)*10)
 node('.liquid').classList.toggle('above',z.depth>=cfg.flood)
 node('.liquid').style.height=(z.depth??0)/scale*100+'%'
 node('.gauge').style.setProperty('--limit',cfg.flood/scale*100+'%')
 node('.gauge span').textContent=cfg.flood
 card.querySelectorAll('.actions button').forEach((b,k)=>{
  b.disabled=!!report?.busy
  b.classList.toggle('pending',report?.payload.zone===i&&report.payload.flooded===!k)
 })
}
const isUnmonitored=r=>r&&r.score==null&&!r.blocked&&r.reasons.includes('Chưa có điểm theo dõi trên tuyến này')
const routePlace=r=>r.name.replace(/^Qua /,'')
const mins=v=>'khoảng '+Math.round(v).toLocaleString('vi-VN')+' phút'
function renderRoute(card,r,i){
 const best=i===data.best
 const alt=isUnmonitored(r)
 card.setAttribute('aria-pressed',i===(selected??data.best))
 card.className='route '+(best?(r.high?'l1':'l0'):r.blocked?'l2':'l-1')
 card.querySelector('.badge').textContent=best?(r.high?'Nguy cơ cao':'Đề xuất'):r.blocked?'Loại tuyến':alt?'Tuyến thay thế, chưa có điểm theo dõi':r.score==null?'Chưa xếp hạng':'Thay thế'
 card.querySelector('.details').textContent=mins(r.minutes)+' đi · '+(alt?'Chưa có điểm theo dõi':'Chi phí '+fmt(r.score))
 card.querySelector('p').textContent=[...r.reasons,...cfg.records.filter(p=>alt&&p.loai==='ngap'&&p.ten===routePlace(r)).map(p=>p.ghi_chu)].join(' · ')
}
function panel(){
 if(!data)return
 const route=tab==='routes',best=data.routes[data.best]
 const blocked=data.routes.filter(r=>r.blocked)
 const alt=data.routes.find(isUnmonitored)
 const caution=best?.high
 const avoid=caution?'Cân nhắc tránh '+routePlace(best):''
 const other=alt?' Tuyến thay thế: '+alt.name+' (chưa có điểm theo dõi).':''
 const blockedNames=blocked.map(routePlace).join(', ')
 const wet=data.zones.filter(z=>z.state==='Đang ngập')
 const high=data.zones.filter(z=>z.risk===2)
 const danger=wet.length?wet:high
 const summary=danger.length>1?danger.length+' vùng':shortNames[data.zones.indexOf(danger[0])]
 $('title').textContent=route?(caution?avoid:best?'Đề xuất: '+best.name:blocked.length?'Tránh '+blockedNames:'Chưa đủ căn cứ để đề xuất'):wet.length?summary+' đang ngập':high.length?summary+' có thể ngập':'Theo dõi ngập mô phỏng'
 $('subtitle').textContent=route?(caution?'Tuyến mẫu · Mô phỏng · phút '+data.minute+' · Nguy cơ cao trong 15 phút tới.'+other:best?'Tuyến mẫu · Mô phỏng · phút '+data.minute+' · '+mins(best.minutes)+' đi':blocked.length?(alt?'Tuyến thay thế: '+alt.name+' (chưa có điểm theo dõi).':'Chưa đủ căn cứ để đề xuất.'):'Kiểm tra lại tình trạng từng vùng trước khi đi.'):
  wet.length?'Mô phỏng phút '+data.minute+' · Nước chưa rút':high.length?'Mô phỏng phút '+data.minute+' · Nguy cơ cao 15 phút tới':data.zones.some(z=>z.risk<0)?'Thiếu dữ liệu dự báo 15 phút tới':'Mô phỏng phút '+data.minute+' · Chưa có cảnh báo cao'
 $('suggest').hidden=route
 $('suggest').querySelector('span').textContent=caution?avoid+' · Nguy cơ cao':best?'Đề xuất: '+best.name+' · '+mins(best.minutes):blocked.length?'Tránh '+blockedNames+(alt?' · Xem tuyến thay thế':' · Xem tuyến'):'Chưa đủ căn cứ để đề xuất · Xem tuyến'
 if(!$('cards').childElementCount)buildCards()
 const cards=$('cards')
 if(route){
  const rank=i=>i===data.best?0:data.routes[i].blocked?3:isUnmonitored(data.routes[i])?1:data.routes[i].score==null?2:1
  const order=data.routes.map((_,i)=>i).sort((a,b)=>rank(a)-rank(b))
  const focus=document.activeElement
  order.forEach((i,pos)=>{
   const card=$('route'+i)
   renderRoute(card,data.routes[i],i)
   if(cards.children[pos]!==card)cards.insertBefore(card,cards.children[pos])
  })
  if(cards.contains(focus)&&document.activeElement!==focus)focus.focus({preventScroll:true})
 }else Array.from(cards.children).forEach((card,i)=>renderZone(card,data.zones[i],i))
 $('note').textContent=route?'Điểm giả định thấp / vừa / cao: '+cfg.points.map(fmt).join(' / ')+'. Chi phí = phút đi + '+cfg.penalty+' × tổng điểm theo vùng.':'Vạch '+cfg.flood+' cm là ngưỡng ngập mô phỏng.'+(cfg.reportsEnabled?' Phiếu thử chỉ lưu trong phiên.':' Gửi phiếu thử đang tắt trên bản công khai.')
}

let rainbarOf
const rainPath=rain=>{const peak=Math.max(...rain,.1);return rain.map((r,i)=>r?'M'+i+' 1h.75v'+-r/peak+'h-.75z':'').join('')}
function timeline(){
 if(!replay||!data)return
 const [ahead,past]=$('rainbar').children
 if(rainbarOf!==replay){
  rainbarOf=replay
  $('rainbar').setAttribute('viewBox','0 0 '+replay.end+' 1')
  ahead.setAttribute('d',rainPath(replay.rain))
 }
 past.setAttribute('d',rainPath(replay.rain.slice(0,data.minute+1)))
 $('time').textContent='Phút '+data.minute
 $('minute').value=data.minute
 $('minute').setAttribute('aria-valuetext','Phút '+data.minute+' trên '+replay.end)
 $('events').replaceChildren()
 $('ticks').replaceChildren()
 for(const [label,t,cls] of replay.marks){
  if(t<0||t>data.minute)continue
  const tick=el('i',cls)
  tick.style.left=t/replay.end*100+'%'
  $('ticks').append(tick)
  $('events').append(el('span',cls,label+' '+t+'′'))
 }
}
function render(){
 if(!replay){
  drawMap()
  return
 }
 data=replay.frames[Math.min(Math.floor(clock),replay.end)]
 timeline()
 if(tab==='sim'){
  charts()
 }else{
  drawMap()
  if(!story&&!live)panel()
 }
}
function syncMode(){
 const event=replay&&cfg?cfg.events[replay.scenario-11]:null
 if(!story)writeStorage('sessionStorage','live',String(live))
 document.body.classList.toggle('live',live)
 document.body.classList.toggle('historic',!!event&&!live)
 $('modebar').hidden=live
 document.querySelector('footer').hidden=live||!!story
 $('mode').value=live?'current':event?'history':'simulation'
 $('event').hidden=!event||live||!replay
 if(event)$('event').value=replay.scenario
 if($('scenario').closest('label'))$('scenario').closest('label').hidden=false
 if(replay){
  $('scenario').value=event?1:replay.scenario
  $('destination').value=replay.destination
 }
 if(cfg)$('voteLevelWrap').hidden=!(cfg.reportsEnabled&&!live)
 $('weather').hidden=!(live&&tab==='map')
 $('modeText').textContent=live?'':event?'Học thuật · Độ sâu là mô phỏng':'Học thuật · 6 kịch bản giả định'
 $('fact').replaceChildren()
 if(event&&!live){
  $('fact').append(el('strong','',event.tram+' · '+event.luong_mua_mm+' mm'),el('p','',event.tu_luc.slice(11)+'–'+event.den_luc.slice(11)+' · '+event.minutes+' phút'),
   link(event.url,'Thực tế ghi nhận'),el('p','',event.thuc_te_ghi_nhan))
  if(event.tu_luc.startsWith('2025-09-30'))$('fact').append(el('p','warn-note','Lưu ý: tổng mưa giữa các nguồn không thống nhất, mô hình chưa được kiểm chứng với mưa cực lớn, không dùng con số này làm độ sâu thực tế.'))
 }
}
function goLive(){
 play(false)
 live=true
 writeStorage('sessionStorage','live','true')
 writeStorage('sessionStorage','routeMode','city')
 $('routeMode').value='city'
 syncMode()
 view('map')
 weather()
}
function ensureAcademicLoaded(){
 if(!cfg){
  message('load','Đang kết nối máy chủ, thử lại sau giây lát.',start)
  return
 }
 if(!replay&&!controller){
  const scenario=+(readStorage('sessionStorage','scenario')??11)
  const rawSeed=readStorage('sessionStorage','seed')
  const seed=rawSeed==null?30:+rawSeed
  const minute=rawSeed==null?cfg.minute:0
  load(scenario,seed,minute)
 }
 if(!resultsLoaded)loadResults()
}
$('mode').onchange=()=>{
 play(false)
 if($('mode').value==='current'){goLive();return}
 if(!cfg){
  $('mode').value='current'
  message('load','Đang kết nối máy chủ, thử lại sau giây lát.',start)
  return
 }
 live=false
 const historic=$('mode').value==='history'
 expand(false)
 syncMode()
 if(!historic)view('sim')
 load(historic?11:+$('scenario').value,historic?30:cfg.seed)
}
$('backLive').onclick=goLive
$('simBackLive').onclick=goLive
$('openReplayMap').onclick=()=>{
 live=false;syncMode()
 $('routeMode').value='city'
 view('map')
 ensureAcademicLoaded()
}
$('openSampleRoutes').onclick=()=>{
 live=false
 $('routeMode').value='sample'
 writeStorage('sessionStorage','routeMode','sample')
 syncMode()
 view('routes')
 ensureAcademicLoaded()
}
$('openAcademicDemo').onclick=()=>startDemo()
$('destination').onchange=()=>{if(replay)load(replay.scenario,replay.seed,data.minute)}
$('event').onchange=()=>{if(replay)load(+$('event').value,replay.seed)}
function view(name){
 if(name==='sim'&&live){
  live=false
 }
 tab=name;selected=null;expand(false)
 if(live&&name==='routes')$('routeMode').value='city'
 const isCityRoute=name==='routes'&&(live||$('routeMode').value==='city')
 $('trip').hidden=live||name!=='routes'||isCityRoute
 document.querySelectorAll('nav button').forEach(b=>{
  if(b.dataset.tab===tab)b.setAttribute('aria-current','page')
  else b.removeAttribute('aria-current')
 })
 if(!story){
  writeStorage('sessionStorage','tab',tab)
  writeStorage('sessionStorage','routeMode',$('routeMode').value)
 }
 $('geo').hidden=tab==='sim';$('sim').hidden=tab!=='sim'
 $('cards').replaceChildren()
 $('geo').classList.toggle('routing',tab==='routes')
 $('summary').hidden=live||tab==='sim'||isCityRoute||!!story
 $('details').hidden=live||tab==='sim'||isCityRoute||!!story
 planner.sync(tab==='routes'&&!story)
 syncMode()
 syncHandleControls()
 if(tab==='sim'){
  ensureAcademicLoaded()
 }else{
  map.invalidateSize({animate:false})
  center()
  updateAreaButton()
  if(live&&tab==='map'&&!$('weather').childElementCount)weather()
 }
 render()
}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>{
 if(story)exitStory(false)
 if(b.dataset.tab!=='sim'&&!live){
  play(false)
  live=true
  $('routeMode').value='city'
 }
 view(b.dataset.tab)
}
$('suggest').onclick=()=>{$('routeMode').value='sample';writeStorage('sessionStorage','routeMode','sample');view('routes')}
let raf
function animate(now){
 if(!playing)return
 // Mốc khung hình đầu có thể sớm hơn thao tác nhấn Phát trong cùng khung.
 const dt=Math.max(0,now-previous)/1000;previous=Math.max(now,previous)
 if(story){
  story.elapsed+=dt
  if(story.elapsed>=cfg.stepSeconds)advance()
 }else if(replay){
  clock=Math.min(replay.end,clock+dt*speed/60)
  if(Math.floor(clock)!==data.minute)render()
  if(clock>=replay.end)play(false)
 }
 if(playing)raf=requestAnimationFrame(animate)
}
function play(on){
 playing=on
 cancelAnimationFrame(raf)
 const btn=story?$('pause'):$('play')
 btn.replaceChildren(icon(on?'pause':'play'))
 btn.setAttribute('aria-label',(on?'Dừng':'Phát')+(story?' demo':''))
 if(on){previous=performance.now();raf=requestAnimationFrame(animate)}
}
$('play').onclick=()=>{
 if(!replay||controller||report?.busy||live)return
 if(clock>=replay.end){clock=0;render()}
 play(!playing)
}
$('minute').oninput=e=>{if(replay){clock=+e.target.value;render()}}
$('reset').onclick=()=>{play(false);clock=0;selected=null;render()}
for(const b of $('speed').children)b.onclick=()=>{
 speed=parseInt(b.textContent)
 for(const btn of $('speed').children)btn.setAttribute('aria-pressed',btn===b)
}
$('speed').firstChild.click()
function step(index){
 story.index=index;story.elapsed=0
 const times=replay.story,z=replay.focus
 clock=times[index];center();render()
 const area=data.zones[z],name=area.name
 const chapters=['Mưa bắt đầu','Cảnh báo sớm','Nguy cơ trên tuyến tăng','Đường đã ngập','Mưa tạm tạnh, nước còn','Nước đã rút']
 $('chapter').textContent=(index+1)+'/6 · '+chapters[index]+' · Phút '+clock
 const alt=data.routes.find(isUnmonitored)
 const texts=[
  'Mưa mô phỏng đạt '+fmt(data.rain)+' mm/phút. Chưa ghi nhận vùng nào ngập.',
  name+' có nguy cơ ngập cao trong 15 phút tới. Mực nước hiện tại '+fmt(area.depth)+' cm.',
  'Nguy cơ trên '+name+' tăng khi xe tới, hiện tuyến thay thế '+(alt?alt.name+' (chưa có điểm theo dõi).':'khác.'),
  name+' ngập '+fmt(area.depth)+' cm. Loại tuyến qua '+shortNames[z]+(alt?'. Tuyến thay thế '+alt.name+' chưa có điểm theo dõi.':'.'),
  name+' còn ngập '+fmt(area.depth)+' cm. Cảnh báo vẫn được giữ.',
  'Nước đã rút tại '+name+'. Hệ thống đã báo trước '+(times[3]-times[1])+' phút.'
 ]
 $('storyText').textContent=texts[index]
 const lead=$('storyZone')
 if(!lead.childElementCount){
  const card=$('zone').content.firstElementChild.cloneNode(true)
  card.querySelector('h2').textContent=name
  lead.append(card)
 }
 renderZone(lead.firstElementChild,area,z)
 $('steps').replaceChildren(...times.map((_,i)=>el('span',i<=index?'done':'')))
 $('next').textContent=index===5?'Kết thúc':'Bước sau'
}
function advance(){
 if(story.index<5)step(story.index+1)
 else if(playing){play(false);$('next').textContent='Kết thúc';$('pause').setAttribute('aria-label','Phát lại demo')}
}
function exitStory(restore=true){
 play(false)
 const saved=story
 if(!saved)return
 story=null
 document.body.classList.remove('story')
 $('narrative').hidden=true;$('demo').disabled=false
 replay=saved.replay||null
 data=replay?replay.frames[Math.min(Math.floor(saved.clock||0),replay.end)]:null
 clock=saved.clock||0
 live=saved.live
 $('routeMode').value=saved.routeMode||(live?'city':'sample')
 if(replay){
  $('minute').max=replay.end
  $('seed').value=replay.seed
 }else{
  rainbarOf=null
  $('play').disabled=true
 }
 syncMode()
 $('demo').focus()
 if(restore)view(saved.tab||'map')
 else view(tab)
 if(live&&tab==='map'&&!$('weather').childElementCount)weather()
}
$('pause').onclick=()=>{
 if(!playing&&story&&story.elapsed>=cfg.stepSeconds)step(0)
 play(!playing)
}
$('next').onclick=()=>story.index===5?exitStory():advance()
$('exit').onclick=()=>exitStory()
document.onkeydown=e=>{if(e.key==='Escape'){if(story)exitStory();else{hideStreetList();expand(false)}}}
function startDemo(){
 if(!cfg){
  message('load','Đang kết nối máy chủ, thử lại sau giây lát.',start)
  return
 }
 if(!story)load(cfg.storyScenario,cfg.storySeed,0,true)
}
$('demo').onclick=startDemo
$('simRetry').onclick=()=>ensureAcademicLoaded()
async function load(scenario,seed,minute=0,demo=false,silent=false){
 const id=++request
 play(false)
 if(controller)controller.abort()
 controller=new AbortController()
 $('play').disabled=true
 $('simStatus').hidden=true
 const retry=()=>load(scenario,seed,minute,demo)
 if(!silent)message('load','Đang tải trận mưa mô phỏng…')
 message('report');report=null
 $('geo').setAttribute('aria-busy','true')
 $('sim').setAttribute('aria-busy','true')
 try{
  const params=new URLSearchParams({scenario,seed,destination:demo?0:+$('destination').value,session:demo?uid():activeSession()})
  const next=await get('/api/replay?'+params,{signal:controller.signal})
  if(id!==request)return
  if(demo&&next.story.length!==6)throw Error('story')
  const frames=next.frames
  next.marks=[
   ['Mưa',frames.findIndex(f=>f.rain>0),''],
   ['Cảnh báo',frames.findIndex(f=>f.zones.some(z=>z.risk===2)),'l1'],
   ['Ngập',frames.findIndex(f=>f.zones.some(z=>z.state==='Đang ngập')),'l2'],
   ['Rút',frames.findIndex(f=>f.zones.some(z=>z.state==='Đã rút')),'l0']
  ]
  next.rain=frames.map(f=>f.rain)
  next.depth=frames[0].zones.map((_,i)=>frames.map(f=>f.zones[i].depth))
  if(demo){story={replay,clock,tab,live,routeMode:$('routeMode').value};live=false}
  replay=next;clock=Math.min(next.end,minute);data=frames[clock]
  syncMode()
  $('minute').max=next.end
  if(!markers.length)initMap()
  if(!$('focus').childElementCount){
   $('focus').replaceChildren(...shortNames.map((n,i)=>new Option(n,i)))
   $('focus').value=next.focus
  }
  if(demo){
   $('demo').disabled=true
   document.body.classList.add('story')
   $('narrative').hidden=false
   view('map');step(0);play(true);$('pause').focus()
  }else{
   writeStorage('sessionStorage','scenario',String(scenario))
   writeStorage('sessionStorage','seed',String(seed))
   $('seed').value=seed
   if(minute===0)selected=null
   render()
  }
  message('load')
 }catch(e){
  if(id===request){
   if(replay){syncMode();$('seed').value=replay.seed}
   const msg='Chưa tải được dữ liệu mô phỏng. '+failure(e)
   message('load',msg,retry)
   $('simStatus').firstChild.textContent=msg+' '
   $('simStatus').hidden=false
  }
 }finally{
  if(id===request){controller=null;$('play').disabled=!replay;$('geo').setAttribute('aria-busy','false');$('sim').setAttribute('aria-busy','false')}
 }
}
$('focus').onchange=()=>render()
$('scenario').onchange=()=>{
 if($('seedform').reportValidity())load(+$('scenario').value,+$('seed').value)
 else if(replay)$('scenario').value=replay.scenario
}
$('seedform').onsubmit=e=>{
 e.preventDefault()
 if(!cfg){message('load','Đang kết nối máy chủ, thử lại sau giây lát.',start);return}
 if(replay)load(replay.scenario,+$('seed').value);else ensureAcademicLoaded()
}
async function loadResults(){
 try{
  results=await get('/api/results');resultError='';resultsLoaded=true
  if(tab==='sim'&&replay)render()
 }catch(e){
  resultError=failure(e)
  $('resultinfo').textContent=resultError
  $('reloadResults').hidden=false
 }
}
$('reloadResults').onclick=loadResults
window.onoffline=()=>{
 if(map.getBounds().intersects(L.latLngBounds(bounds)))ensureBackground()
 const msg=live?(features?'Mất mạng. Đang giữ nền Bách Khoa đã tải. Không coi mất bản đồ là không ngập.':'Mất mạng. Chưa tải được nền bản đồ. Không coi mất bản đồ là không ngập.'):
  (replay?'Mất mạng. Có thể tiếp tục xem trận đã tải trong Học thuật.':'Mất mạng. Chưa tải được dữ liệu mô phỏng.')
 message('offline',msg,()=>navigator.onLine?message('offline'):window.onoffline())
}
window.ononline=()=>message('offline')
let settingsRequest=null,mapViewReady=false
async function start(){
 const forceDemo=new URLSearchParams(location.search).get('demo')==='1'
 if(!mapViewReady){
  map.setView([21.005,105.845],13,{animate:false})
  mapViewReady=true
 }
 if(!forceDemo&&live&&!settingsRequest){
  view(tab)
 }
 if(settingsRequest)settingsRequest.abort()
 const req=new AbortController()
 settingsRequest=req
 const t=makeTimeoutSignal(10000,req.signal)
 const wakeTimer=setTimeout(()=>{
  if(settingsRequest===req&&!cfg)message('load','Máy chủ đang khởi động hoặc mạng chậm. Vẫn có thể tra mưa và tìm tuyến.')
 },1500)
 try{
  const loaded=await get('/api/settings',{signal:t.signal})
  if(settingsRequest!==req)return
  cfg=loaded
  message('load')
  $('scenario').replaceChildren(...Object.entries(cfg.scenarios).map(([v,name])=>new Option(name,v)))
  $('seed').max=cfg.maxSeed
  $('seed').value=readStorage('sessionStorage','seed')??30
  $('event').replaceChildren(...cfg.events.map((r,i)=>new Option(r.tu_luc.slice(0,10).split('-').reverse().join('/')+' · '+r.luong_mua_mm+' mm',11+i)))
  $('destination').replaceChildren(...cfg.destinations.map((d,i)=>new Option(d,i)))
  $('focus').replaceChildren(...shortNames.map((n,i)=>new Option(n,i)))
  $('focus').value=2
  initMap()
  renderRoom()
  if(cfg.reportsEnabled)await refreshRoom(true)
  if(forceDemo){
   live=true
   tab='map'
   $('routeMode').value='city'
   view('map')
   await load(cfg.storyScenario,cfg.storySeed,0,true)
   return
  }
  const savedRouteMode=readStorage('sessionStorage','routeMode')
  if(savedRouteMode)$('routeMode').value=live?'city':savedRouteMode
  if(!live){
   view(tab)
   ensureAcademicLoaded()
  }else if(tab!=='map'){
   view(tab)
  }
 }catch{
  if(settingsRequest!==req)return
  message('load',forceDemo?failure(new TypeError()):'Máy chủ đang khởi động hoặc mất kết nối. Vẫn có thể tra mưa và tìm tuyến.',start)
 }finally{
  clearTimeout(wakeTimer)
  t.clear()
  if(settingsRequest===req)settingsRequest=null
 }
}
window.onresize=()=>{
 if(tab==='sim'&&data)render()
 else{map.invalidateSize({animate:false});center();updateAreaButton()}
}
start()
function surface(id){
 const node=$(id),ratio=window.devicePixelRatio||1
 const width=node.clientWidth,height=node.clientHeight
 node.width=width*ratio;node.height=height*ratio
 const ctx=node.getContext('2d');ctx.scale(ratio,ratio)
 ctx.font='12px Be Vietnam Pro, sans-serif';ctx.fillStyle='#4b6072';ctx.strokeStyle='#dbe4eb'
 return {ctx,width,height}
}
function canvas(id,max,step=max/4){
 const {ctx,width,height}=surface(id)
 const y=v=>height-22-(height-40)*v/max
 for(let n=0;n<=max;n+=step){
  ctx.fillText(fmt(n),0,y(n)+3);ctx.beginPath();ctx.moveTo(30,y(n));ctx.lineTo(width,y(n));ctx.stroke()
 }
 return {ctx,y,width,height}
}
function hydro(){
 if(!replay||!data)return
 const {ctx,width,height}=surface('hydro'),bold='600 12px Be Vietnam Pro, sans-serif',plain=ctx.font
 const left=30,right=width-118,now=data.minute,focus=+$('focus').value
 const x=i=>left+(right-left)*i/replay.end
 const rainTop=20,rainHeight=height*.22,top=rainTop+rainHeight+34,base=height-22
 const rainPeak=Math.max(...replay.rain,.1),peak=Math.max(cfg.flood+5,...replay.depth.flat())
 const stepVal=5*Math.ceil(peak/20),max=stepVal*Math.ceil(peak/stepVal),y=v=>base-(base-top)*v/max
 const line=(x1,y1,x2,y2,color,size=1,dash=[])=>{
  ctx.strokeStyle=color;ctx.lineWidth=size;ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.setLineDash([])
 }
 ctx.fillText('Mưa, mm/phút · cao nhất '+fmt(rainPeak),left,12)
 ctx.fillText('Độ sâu, cm',left,top-12)
 replay.rain.forEach((r,i)=>{ctx.fillStyle=i<=now?'#0a76ba':'#cfe0ec';ctx.fillRect(x(i),rainTop,Math.max(1,(x(1)-left)*.75),r/rainPeak*rainHeight)})
 ctx.fillStyle='#4b6072'
 for(let n=0;n<=max;n+=stepVal){line(left,y(n),right,y(n),'#dbe4eb');ctx.fillText(n,left-8-ctx.measureText(n).width,y(n)+4)}
 line(left,y(cfg.flood),right,y(cfg.flood),'#7d1738',1.5,[6,4])
 const ticks=width<500?2:5
 for(let i=0;i<=ticks;i++){const m=Math.round(replay.end*i/ticks);ctx.fillText(m+'′',x(m)-(i?10:0),height-4)}
 ctx.lineJoin='round'
 for(const i of [...data.zones.keys()].sort((a,b)=>(a===focus)-(b===focus))){
  const values=replay.depth[i]
  ctx.strokeStyle=i===focus?'#0b3a5b':'#a3b4c2';ctx.lineWidth=i===focus?3:1.5;ctx.beginPath()
  for(let m=0;m<=now;m++)if(values[m]!==null)ctx[m&&values[m-1]!==null?'lineTo':'moveTo'](x(m),y(values[m]))
  ctx.stroke()
 }
 line(x(now),rainTop,x(now),base,'#0f2536')
 const labels=data.zones.map((z,i)=>({i,y:y(z.depth??0),text:shortNames[i]+' '+fmt(z.depth)})).sort((a,b)=>a.y-b.y)
 labels.forEach((l,k)=>{if(k)l.y=Math.max(l.y,labels[k-1].y+15)})
 for(let k=labels.length-1,limit=base;k>=0;k--,limit-=15)labels[k].y=Math.min(labels[k].y,limit)
 for(const l of labels){
  ctx.font=l.i===focus?bold:plain;ctx.fillStyle='white';ctx.fillRect(x(now)+4,l.y-8,ctx.measureText(l.text).width+6,15)
  ctx.fillStyle=l.i===focus?'#0b3a5b':'#4b6072';ctx.fillText(l.text,x(now)+7,l.y+4)
 }
 ctx.font=bold;ctx.fillStyle='#7d1738'
 const limit='Ngưỡng '+cfg.flood+' cm'
 if(x(now)>left+110||x(now)<left+4&&width<500)ctx.fillText(limit,left+6,y(cfg.flood)-6)
 else ctx.fillText(limit,right-ctx.measureText(limit).width,y(cfg.flood)-6)
}
function fillTable(id,rows){
 const table=el('table')
 for(const values of rows){
  const tr=el('tr')
  for(const v of values)tr.append(el(table.children.length?'td':'th','',v))
  table.append(tr)
 }
 $(id).replaceChildren(table)
}
let study
function showStudy(){
 if(!study||!replay||replay.scenario>6)return
 const entry=study[replay.scenario]
 const num=v=>v.toLocaleString('vi-VN',{maximumFractionDigits:2})
 const pct=v=>v==null?'—':num(v*100)+'%'
 $('studyInfo').textContent='Kịch bản '+replay.scenario+' · Trung bình 10 seed, mỗi seed 80 trận mô phỏng.'
 fillTable('b2',[['Mô hình','Báo đúng','Phát hiện','F1'],...entry.b2.map((row,i)=>['M'+i,...row.map(pct)])])
 const names=['Nhanh nhất','Tránh ngập hiện tại','NgậpMap']
 fillTable('rq3',[['Chọn tuyến','Gặp ngập','Cùng lượt','Bỏ qua'],...entry.rq3.map((row,i)=>[names[i],pct(row[0]),pct(row[4]),pct(row[3])])])
 $('travel').textContent='Thời gian đi trung bình (phút): '+entry.rq3.map((r,i)=>names[i]+' '+(r[1]==null?'—':num(r[1]))).join(' · ')+'.'
 $('studyData').hidden=false
}
async function loadStudy(){
 if(study||$('study').hasAttribute('aria-busy'))return
 $('study').setAttribute('aria-busy','true')
 $('studyRetry').hidden=true
 $('studyInfo').textContent='Đang tải kết quả kiểm định…'
 try{
  study=await get('/static/study.json')
  showStudy()
 }catch{
  study=null
  $('studyInfo').textContent='Chưa đọc được kết quả kiểm định. Kiểm tra kết nối hoặc chạy python study.py.'
  $('studyRetry').hidden=false
 }finally{$('study').removeAttribute('aria-busy')}
}
$('study').ontoggle=()=>{if($('study').open)loadStudy()}
$('studyRetry').onclick=loadStudy
function charts(){
 if(!replay||!data)return
 hydro()
 const alarm=replay.marks[1][1],flood=replay.marks[2][1]
 const fallen=replay.rain.slice(0,data.minute+1),depths=data.zones.map(z=>z.depth).filter(d=>d!=null)
 $('kpi').replaceChildren(...[
  ['Mưa đến lúc này'+(fallen.includes(null)?' · thiếu số đo':''),fmt(fallen.reduce((a,b)=>a+b,0))+' mm'],
  ['Sâu nhất lúc này',depths.length?fmt(Math.max(...depths))+' cm':'—'],
  ['Điểm đang ngập',data.zones.filter(z=>z.state==='Đang ngập').length+' / '+data.zones.length],
  ['Từ cảnh báo đến ngập',alarm>=0&&flood>=alarm&&flood<=data.minute?flood-alarm+' phút':'—']
 ].map(([label,value])=>{const box=el('div','',label);box.append(el('b','',value));return box}))
 const rain=replay.rain[data.minute]
 $('rainSummary').textContent='Phút '+data.minute+' · '+(rain==null?'Thiếu số đo mưa':fmt(rain)+' mm/phút')
 $('waterSummary').textContent='Nét đứt đỏ: ngưỡng ngập '+cfg.flood+' cm. Phút '+data.minute+' · '+
  data.zones.map(z=>z.name+' '+(z.depth==null?'thiếu số đo':fmt(z.depth)+' cm')).join(' · ')
 $('study').parentElement.hidden=replay.scenario>6
 if(replay.scenario>6){delete $('bars').dataset.chart;return}
 const chartKey=replay.scenario+'-'+results.length+'-'+$('bars').clientWidth+'-'+$('bars').clientHeight+'-'+resultError
 if($('bars').dataset.chart===chartKey)return
 $('bars').dataset.chart=chartKey
 showStudy()
 const rows=results.filter(r=>+r.kich_ban===replay.scenario&&r.nguon==='Mưa dự kiến'&&r.thong_ke==='TB')
 $('resultinfo').textContent=rows.length?'Kịch bản '+replay.scenario+' · Mưa dự kiến · 10 seed × 80 trận kiểm tra. Chấm theo vùng–trận, kể cả khi báo trước hơn 15 phút.':resultError||'Chưa có kết quả. Chạy python experiment.py rồi thử lại.'
 $('reloadResults').hidden=!!rows.length
 document.querySelector('.results').hidden=!rows.length
 if(!rows.length)return
 fillTable('table',[['Mô hình','Báo đúng','Phát hiện','Bỏ sót','Báo nhầm','Phút trước'],...rows.map(r=>[r.mo_hinh,...[r.precision,r.recall].map(v=>v===''?'':fmt(v*100)+'%'),...[r.bo_sot,r.bao_nham,r.phut_truoc].map(v=>v===''?'':fmt(+v))])])
 const {ctx,y,width,height}=canvas('bars',100)
 rows.forEach((r,i)=>{
  const x=30+(width-30)*(i+.5)/3
  ctx.fillStyle='#344658';ctx.fillText(r.mo_hinh,x-9,height-4)
  for(const [j,value] of [r.precision,r.recall].entries()){
   ctx.fillStyle=j?'#0a76ba':'#0b3a5b'
   const offset=Math.min(25,(width-30)/12)
   const mid=x+(j?offset:-offset)
   ctx.fillRect(mid-11,y(value*100),22,y(0)-y(value*100))
   if(value!==''){
    ctx.textAlign='center';ctx.fillText((width<330?Math.round(value*100):fmt(value*100))+'%',mid,y(value*100)-4,2*offset-2);ctx.textAlign='start'
   }
  }
 })
}
