// One session per tab. Each tick reads corrected rows and the current source policy.
let watch=null, watchLayout=0
const watchDrafts=new WeakMap()
const monitorIntervals=[10,30,60,300,900]
function validateWatch(seconds,limit,size){
  if(!monitorIntervals.includes(seconds)||!Number.isInteger(limit)||limit<1||limit>size)
    throw Error('Choose a whole number from 1 to '+size+'.')
}
function advanceWatch(job,flagged){
  const alert=flagged>=job.threshold
  const status=alert?(job.alert?'Alert active':'Alert triggered'):(job.alert?'Alert cleared':'Below threshold')
  job.alert=alert
  job.count++
  if(job.replay){
    if(job.index===13)job.state='complete'
    else job.index++
  }
  return status
}
function monitorDraft(s){
  if(!watchDrafts.has(s))watchDrafts.set(s,{seconds:s.rows?60:10,limit:s.rows?'1':'3',mode:s.rows?'fixed':'replay'})
  return watchDrafts.get(s)
}
function readWatch(){
  const source=activeSource(), form=document.getElementById('watchSetup')
  const d=monitorDraft(source)
  d.limit=form.elements.limit.value.trim()
  d.seconds=Number(form.elements.interval.value)
  d.mode=form.elements.mode.value
  const threshold=/^\d+$/.test(d.limit)?Number(d.limit):NaN
  const button=document.getElementById('startWatchButton'), error=document.getElementById('watchError')
  try{
    validateWatch(d.seconds,threshold,source.rows?.length||500)
    if(source.persist&&issue)throw Error('Resolve the storage warning before starting a monitor.')
    error.textContent=''
    button.disabled=false
    return {source,seconds:d.seconds,threshold,replay:d.mode==='replay',index:d.mode==='replay'?0:batch}
  }catch(e){
    error.textContent=e.message
    button.disabled=true
    return null
  }
}
function startWatch(){
  if(watch)return
  const settings=readWatch()
  if(!settings)return
  watch={...settings,state:'running',count:0,alert:false}
  tickWatch()
}
function stopWatch(redraw=true){
  if(watch)clearTimeout(watch.timer)
  watch=null
  if(redraw)render()
}
function pauseWatch(){
  if(!watch)return
  clearTimeout(watch.timer)
  if(watch.state==='paused'){
    watch.state='running'
    tickWatch()
  }else{
    watch.state='paused'
    render()
  }
}
function tickWatch(){
  const j=watch
  if(!j||j.state!=='running')return
  clearTimeout(j.timer)
  if(j.source.persist&&issue){
    j.state='paused'
    j.message='Monitoring paused. Resolve the storage warning before resuming.'
  }else{
    const {source,index,threshold}=j
    const result=scan(corrections.rows(source,index,dirty),source.rules)
    const values=summarize(result)
    const run=recordRun(source,{kind:'monitor',index,threshold},result,values)
    j.last=run
    const status=advanceWatch(j,values[2])
    j.message=status+' · '+(source.rows?'CSV':'Batch '+num(index))+' · '+values[2]+' flagged'
    if(j.state==='running'){
      j.due=Date.now()+j.seconds*1000
      j.timer=setTimeout(()=>{if(watch===j)tickWatch()},j.seconds*1000)
    }
  }
  if(view===6||view===4)render()
  else syncMonitor()
  document.getElementById('announcements').textContent=j.source.name+' · '+j.message
}
function syncMonitor(){
  const chip=document.getElementById('watchChip')
  if(!chip)return
  chip.innerHTML=watch&&view!==6?`<button class="${watch.alert?'high':''}" onclick="change(6)" title="${esc(watch.source.name)}">${icon(15,16)} <span class=watchSource>${esc(watch.source.name)}${watch.source.rows||!watch.last?'':' · '+num(watch.last.batch)}</span> ${watch.state==='paused'?'Paused':watch.state==='complete'?'Replay ended':'Monitoring'} · ${watch.alert?'Alert · ':''}${watch.last?.values[2]??0} flagged</button>`:''
  if(view===6&&!watch)readWatch()
}
function monitorReview(index){
  const source=watch?.source||activeSource()
  workspace.select(workspace.sources.indexOf(source))
  view=1
  pick(index,'','open')
  scrollTo(0,0)
}
const checkTime=t=>new Date(t).toLocaleTimeString('en-CA',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
function monitorControls(source){
  const d=monitorDraft(source)
  if(watch){
    const j=watch
    return `<article class=watchSetup>
      <div class=row><h2>${j.replay?'Demo replay':'Recurring check'}</h2><strong class=watchStatus>${({running:'Running',paused:'Paused',complete:'Complete'})[j.state]}</strong></div>
      <p>${esc(source.name)} · ${j.replay?j.count+' of 14 batches':source.rows?'Imported CSV':'Batch '+num(j.index)}</p>
      <div class=watchFacts><div>Interval<b>${j.seconds<60?j.seconds+' seconds':j.seconds/60+' min'}</b></div><div>Alert at<b>${j.threshold} flagged</b></div>
      <div>${j.state==='running'?'Next check':'Checks run'}<b>${j.state==='running'?checkTime(j.due):j.count}</b></div></div>
      <div class=flex>${j.state!=='complete'?`<button class=primary onclick="pauseWatch()">${j.state==='paused'?'Resume':'Pause'}</button>
      ${j.state==='running'?`<button onclick="tickWatch()">${j.replay?'Next batch':'Check now'}</button>`:''}`:''}
      <button onclick="stopWatch()">${j.state==='complete'?'New monitor':'Stop'}</button></div>
    </article>`
  }
  return `<article class=watchSetup><div class=row><h2>Set up monitoring</h2><small>Off</small></div>
    <form id=watchSetup onsubmit="event.preventDefault();startWatch()" oninput="readWatch()">
      <label>Check<select name=mode>${source.rows?'':`<option value=replay ${d.mode==='replay'?'selected':''}>Replay batches 01–14</option>`}
        <option value=fixed ${d.mode==='fixed'?'selected':''}>${source.rows?'Imported CSV':'Repeat batch '+num(batch)}</option></select></label>
      <div class=watchInputs><label>Every<select name=interval>${monitorIntervals.map(n=>`<option value=${n} ${d.seconds===n?'selected':''}>${n<60?n+' sec':n/60+' min'}</option>`).join('')}</select></label>
      <label>Alert at (flagged orders)<input name=limit inputmode=numeric maxlength=5 value="${esc(d.limit)}"></label></div>
      <p role=alert id=watchError></p>
      <button id=startWatchButton class=primary>${icon(15)} Start monitoring</button>
    </form></article>`
}
function monitorPlot(source,runs){
  const show=runs.slice(0,14).reverse()
  const preview=!show.length
  const data=preview?Array.from({length:source.rows?1:14},(_,index)=>({
    batch:index,values:summarize(scan(corrections.rows(source,index,dirty),source.rules))
  })):show
  const max=Math.max(1,...data.map(r=>r.values[2]))
  return `<article class=watchPlot><div class=row><h2>${preview?'Source preview':'Flagged orders'}</h2><small>${preview?'Before monitoring':show.length===1?'1 check':'Last '+show.length+' checks · oldest first'}</small></div>
    <div class=bars>${data.map((r,i)=>`<button class="${preview?'sampleBar':r.values[2]>=r.threshold?'warnBar':'passBar'}" title="${source.rows?'CSV':'Batch '+num(r.batch)} · ${r.values[2]} flagged${preview?'':' · '+checkTime(r.at)}" onclick="monitorReview(${r.batch})"><b>${r.values[2]}</b><i style="height:${Math.max(2,r.values[2]/max*110)}px"></i><small>${preview&&!source.rows?num(i):num(i)}</small></button>`).join('')}</div>
    <p>${preview?(source.rows?'Current import':'Batch number · Current rules'):'Check number · Coral bars reached the alert threshold.'}</p></article>`
}
function monitorPage(){
  const source=watch?.source||activeSource()
  const runs=timeline.filter(r=>r.uid===source.uid&&r.action==='monitor')
  const latest=watch?.last||runs[0]
  const alert=latest&&latest.values[2]>=latest.threshold
  const activity=runs.slice(0,14).map(r=>`<button class="watchEntry ${r.values[2]>=r.threshold?'breach':''}" onclick="monitorReview(${r.batch})">
    <span>${source.rows?'CSV':'Batch '+num(r.batch)}<small>${new Date(r.at).toLocaleDateString('en-CA',{month:'short',day:'numeric'})} · ${checkTime(r.at)}</small></span>
    <b>${r.values[2]} flagged<small>${formatMetric(0,r.values[0])} pass</small></b><strong>${r.values[2]>=r.threshold?'Alert':'Below limit'}<small>Limit ≥ ${r.threshold}</small></strong>${icon(9,16)}</button>`).join('')
  return `<div class="page monitoring watch${watchLayout}">
    <div class=row><div><h1>Monitoring</h1><p>${esc(source.name)} · ${source.persist?storeMode.label:'Temporary CSV'}</p></div>
    <nav aria-label="Monitoring layouts">${['Pulse','Log','Tiles'].map((label,i)=>`<button class="${i===watchLayout?'on':''}" aria-pressed="${i===watchLayout}" onclick="watchLayout=${i};render()">${icon([15,2,1][i],16)} ${label}</button>`).join('')}</nav></div>
    <div class="row watchBanner ${alert?'breach':''}"><div class=flex><span class=watchIcon>${icon(alert?7:15,24)}</span><div><h2>${watch?watch.message:latest?'Last check · '+latest.values[2]+' flagged'+(alert?' · Alert':''):'Ready for your first check'}</h2><p>${latest?'Scan successful · '+checkTime(latest.at)+' · '+formatMetric(0,latest.values[0])+' pass · '+money(latest.values[3])+' approved':'The first scan runs immediately. Alerts appear here and in the header.'}</p></div></div>
    ${latest?`<button onclick="monitorReview(${latest.batch})">Review current orders ${icon(9,15)}</button>`:''}</div>
    <div class=watchGrid>${monitorControls(source)}
    ${monitorPlot(source,runs)}
    <article class=watchLog><div class=row><h2>Recent checks</h2><button onclick="historyFilter=(watch?.source||activeSource()).uid;change(4)">Scan history ${icon(9,14)}</button></div>
    ${activity?`<div class=watchList>${activity}</div><p>Select a check to inspect current orders.</p>`:'<p>No monitor runs yet. Each check will include its time, pass rate and alert limit.</p>'}</article>
    </div><footer>One monitor per tab. Reloading or closing stops it. Background tabs can delay checks. ${source.rows?'Checks use the imported copy and any corrections. Reimport to read a changed file.':'Replay uses your current rules and corrections, then stops after batch 14.'}</footer>
  </div>`
}
if(typeof module!=='undefined')module.exports={validateWatch,advanceWatch}
