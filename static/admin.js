(function(){
 'use strict'
 const $=id=>document.getElementById(id)
 const el=(tag,cls='',text='')=>{
  const node=document.createElement(tag)
  if(cls)node.className=cls
  node.textContent=text
  return node
 }
 let csrfToken=''
 let activePanel='overview'

 function setStatus(id,text,isError=false){
  const node=$(id)
  node.textContent=text||''
  node.classList.toggle('error',Boolean(isError))
 }
 const fmtTime=ts=>ts?new Date(ts*1000).toLocaleString('vi-VN'):'—'
 async function api(path,options={}){
  const method=(options.method||'GET').toUpperCase()
  const headers=Object.assign({},options.headers||{})
  if(options.body!==undefined&&!headers['Content-Type'])headers['Content-Type']='application/json'
  if(method!=='GET'&&csrfToken)headers['X-CSRF-Token']=csrfToken
  const res=await fetch(path,{method,headers,body:options.body,credentials:'same-origin'})
  if(res.status===401&&path!=='/api/admin/login'){
   showLogin('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
   throw new Error('401')
  }
  const text=await res.text()
  let data=null
  try{data=text?JSON.parse(text):null}catch{data=null}
  if(!res.ok){
   const err=new Error((data&&data.detail)||('HTTP '+res.status))
   err.status=res.status
   throw err
  }
  return data
 }

 function showLogin(msg=''){
  csrfToken=''
  $('loginView').hidden=false
  $('adminApp').hidden=true
  $('sessionBar').hidden=true
  setStatus('loginStatus',msg,Boolean(msg))
 }
 function showApp(info){
  csrfToken=info.csrfToken
  $('adminUser').textContent='Tài khoản: '+info.username
  $('loginView').hidden=true
  $('adminApp').hidden=false
  $('sessionBar').hidden=false
  setStatus('loginStatus','')
  switchPanel(activePanel)
 }

 function switchPanel(name){
  activePanel=name
  document.querySelectorAll('.tabs button').forEach(btn=>{
   btn.setAttribute('aria-selected',String(btn.dataset.panel===name))
  })
  for(const key of ['overview','reports','configs','forecasts','audit']){
   $('panel-'+key).hidden=key!==name
  }
  if(name==='overview')loadOverview()
  else if(name==='reports')loadReports()
  else if(name==='configs')loadConfigs()
  else if(name==='forecasts')loadForecasts()
  else if(name==='audit')loadAudit()
 }

 function makeTable(targetId,columns,rows){
  const host=$(targetId)
  if(!rows.length){
   host.replaceChildren(el('p','muted','Chưa có dữ liệu.'))
   return
  }
  const table=el('table')
  const thead=el('thead')
  const hrow=el('tr')
  for(const col of columns)hrow.append(el('th','',col))
  thead.append(hrow)
  const tbody=el('tbody')
  for(const cells of rows){
   const tr=el('tr')
   for(const cell of cells){
    const td=el('td')
    if(cell&&typeof cell==='object'&&cell.nodeType===1)td.append(cell)
    else td.textContent=cell==null?'—':String(cell)
    tr.append(td)
   }
   tbody.append(tr)
  }
  table.append(thead,tbody)
  host.replaceChildren(table)
 }

 async function loadOverview(){
  try{
   const data=await api('/api/admin/overview')
   const cards=[
    ['Sức khỏe API',data.health.status],
    ['Dữ liệu lõi',data.health.data],
    ['Báo cáo thử',data.reportsEnabled?'BẬT':'TẮT'],
    ['Phòng RAM',data.activeRooms],
    ['session_reports',data.counts.session_reports],
    ['config_versions',data.counts.config_versions],
    ['forecast_logs (F7)',data.counts.forecast_logs],
    ['admin_audit_logs',data.counts.admin_audit_logs]
   ]
   const grid=$('overviewGrid')
   grid.replaceChildren(...cards.map(([k,v])=>{
    const box=el('div','stat')
    box.append(el('span','',k),el('b','',v==null?'—':String(v)))
    return box
   }))
   setStatus('globalStatus','')
  }catch(err){if(err.message!=='401')setStatus('globalStatus','Lỗi tải tổng quan: '+err.message,true)}
 }

 async function loadReports(){
  const status=$('reportFilter').value
  try{
   const qs=new URLSearchParams({limit:'50',offset:'0'})
   if(status)qs.set('status',status)
   const data=await api('/api/admin/reports?'+qs)
   const rows=data.items.map(item=>{
    const acts=el('div','actions')
    for(const [val,label] of [['verified','Xác nhận'],['rejected','Từ chối'],['pending','Chờ']]){
     const btn=el('button','',label)
     btn.type='button'
     btn.onclick=async()=>{
      try{
       await api('/api/admin/reports/'+item.id,{method:'PATCH',body:JSON.stringify({review_status:val,reason:'Duyệt từ /admin'})})
       setStatus('globalStatus','Đã cập nhật phiếu #'+item.id+' → '+val)
       loadReports()
      }catch(err){if(err.message!=='401')setStatus('globalStatus','Lỗi duyệt phiếu: '+err.message,true)}
     }
     acts.append(btn)
    }
    const pill=el('span','pill '+(item.review_status==='verified'?'ok':item.review_status==='rejected'?'err':'warn'),item.review_status)
    return [item.id,item.scenario+'/'+item.seed+' · p'+item.minute,'Vùng '+item.zone,item.flooded?'Ngập':'Khô',item.water_level||'—',item.deviceMasked,pill,fmtTime(item.created_at),acts]
   })
   makeTable('reportsTable',['ID','Kịch bản/Phút','Vùng','Phiếu','Mức nước','Thiết bị','Trạng thái','Thời gian','Thao tác'],rows)
  }catch(err){if(err.message!=='401')setStatus('globalStatus','Lỗi tải phản ánh: '+err.message,true)}
 }

 async function loadConfigs(){
  try{
   const data=await api('/api/admin/configs?limit=50&offset=0')
   const rows=data.items.map(item=>{
    const pill=el('span','pill '+(item.active?'ok':'warn'),item.active?'active':'inactive')
    const btn=el('button','',item.active?'Đang bật':'Kích hoạt')
    btn.type='button'
    btn.disabled=Boolean(item.active)
    btn.onclick=async()=>{
     try{
      await api('/api/admin/configs/'+item.id+'/activate',{method:'POST',body:JSON.stringify({reason:'Kích hoạt từ /admin'})})
      setStatus('globalStatus','Đã kích hoạt cấu hình #'+item.id)
      loadConfigs()
     }catch(err){if(err.message!=='401')setStatus('globalStatus','Lỗi kích hoạt: '+err.message,true)}
    }
    return [item.id,item.kind,item.entity_key,'v'+item.version,pill,item.payload_json,fmtTime(item.created_at),btn]
   })
   makeTable('configsTable',['ID','Loại','Đối tượng','Phiên bản','Trạng thái','Payload','Thời gian','Thao tác'],rows)
  }catch(err){if(err.message!=='401')setStatus('globalStatus','Lỗi tải cấu hình: '+err.message,true)}
 }

 async function loadForecasts(){
  try{
   const data=await api('/api/admin/forecasts?limit=50&offset=0')
   const rows=data.items.map(item=>[
    item.id,fmtTime(item.issued_at),item.scenario+'/'+item.seed+' · p'+item.minute,'Vùng '+item.zone,
    item.horizon+'p'+(item.horizon===30?' (TN)':''),Number(item.theta).toFixed(2),item.risk_level,item.high?'Có':'Không',item.config_version_id??'—'
   ])
   makeTable('forecastsTable',['ID','Phát hành','Kịch bản/Phút','Vùng','Chân trời','Theta','Mức rủi ro','High','Cấu hình'],rows)
  }catch(err){if(err.message!=='401')setStatus('globalStatus','Lỗi tải nhật ký dự báo: '+err.message,true)}
 }

 async function loadAudit(){
  try{
   const data=await api('/api/admin/audit?limit=50&offset=0')
   const rows=data.items.map(item=>[
    item.id,fmtTime(item.created_at),item.actor,item.action,item.report_id??'—',item.config_version_id??'—',item.reason||'',item.after_json||''
   ])
   makeTable('auditTable',['ID','Thời gian','Tác nhân','Hành động','Phiếu','Cấu hình','Lý do','Chi tiết'],rows)
  }catch(err){if(err.message!=='401')setStatus('globalStatus','Lỗi tải audit log: '+err.message,true)}
 }

 $('loginForm').onsubmit=async e=>{
  e.preventDefault()
  setStatus('loginStatus','Đang đăng nhập…')
  try{
   const info=await api('/api/admin/login',{method:'POST',body:JSON.stringify({username:$('username').value.trim(),password:$('password').value})})
   $('password').value=''
   showApp(info)
  }catch(err){
   if(err.status===429)setStatus('loginStatus','Đã tạm khóa đăng nhập do sai quá 5 lần. Thử lại sau 15 phút.',true)
   else if(err.status===401)setStatus('loginStatus','Sai tài khoản hoặc mật khẩu.',true)
   else setStatus('loginStatus','Lỗi đăng nhập: '+err.message,true)
  }
 }
 $('logoutBtn').onclick=async()=>{
  try{
   await api('/api/admin/logout',{method:'POST'})
   showLogin('Đã đăng xuất.')
  }catch(err){
   if(err.message!=='401')setStatus('globalStatus','Chưa xác nhận được đăng xuất trên máy chủ: '+err.message,true)
  }
 }
 document.querySelectorAll('.tabs button').forEach(btn=>{btn.onclick=()=>switchPanel(btn.dataset.panel)})
 $('refreshOverview').onclick=loadOverview
 $('refreshReports').onclick=loadReports
 $('reportFilter').onchange=loadReports
 $('refreshConfigs').onclick=loadConfigs
 $('refreshForecasts').onclick=loadForecasts
 $('refreshAudit').onclick=loadAudit

 $('configForm').onsubmit=async e=>{
  e.preventDefault()
  let payload
  try{
   payload=JSON.parse($('cfgPayload').value)
   if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('Phải là JSON object')
  }catch(err){setStatus('globalStatus','Payload JSON không hợp lệ: '+err.message,true);return}
  try{
   const res=await api('/api/admin/configs',{method:'POST',body:JSON.stringify({kind:$('cfgKind').value,entity_key:$('cfgKey').value.trim(),payload,reason:$('cfgReason').value.trim()})})
   setStatus('globalStatus','Đã tạo cấu hình #'+res.id+' (v'+res.version+')')
   loadConfigs()
  }catch(err){if(err.message!=='401')setStatus('globalStatus','Lỗi tạo cấu hình: '+err.message,true)}
 }

 $('forecastForm').onsubmit=async e=>{
  e.preventDefault()
  const rawCfg=$('fcConfigId').value.trim()
  const body={
   scenario:Number($('fcScenario').value),
   seed:Number($('fcSeed').value),
   minute:Number($('fcMinute').value),
   zone:Number($('fcZone').value),
   destination:0,
   horizon:Number($('fcHorizon').value),
   config_version_id:rawCfg?Number(rawCfg):null,
   reason:$('fcReason').value.trim()
  }
  try{
   const res=await api('/api/forecasts/issue',{method:'POST',body:JSON.stringify(body)})
   setStatus('globalStatus','Đã ghi bản tin dự báo bất biến #'+res.id)
   loadForecasts()
  }catch(err){if(err.message!=='401')setStatus('globalStatus','Lỗi phát hành dự báo: '+err.message,true)}
 }

 api('/api/admin/me').then(showApp).catch(()=>showLogin(''))
})()
