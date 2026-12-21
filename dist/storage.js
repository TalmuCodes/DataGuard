// Both stores use optimistic revisions, so an older tab cannot overwrite newer work.
function browserStore(){
  let db
  function execute(write, revision, data){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('workspaces',write?'readwrite':'readonly')
      const table=tx.objectStore('workspaces')
      const read=table.get('personal')
      let result,conflict=false
      read.onsuccess=()=>{
        result=read.result||{revision:0,data:null}
        if(!write)return
        if(result.revision!==revision){conflict=true;tx.abort();return}
        result={revision:revision+1,data}
        table.put(result,'personal')
      }
      tx.oncomplete=()=>resolve(result)
      tx.onabort=()=>reject(new Error(conflict?'conflict':'storage'))
    })
  }
  return {
    label:'This browser',
    async load(){
      db=await new Promise((resolve,reject)=>{
        const open=indexedDB.open('dataguard-orders',1)
        open.onupgradeneeded=()=>open.result.createObjectStore('workspaces')
        open.onsuccess=()=>resolve(open.result)
        open.onerror=open.onblocked=()=>reject(Error('storage'))
      })
      return execute(false)
    },
    save:(revision,data)=>execute(true,revision,data)
  }
}
function localServerStore(){
  async function request(options){
    const r=await fetch('/api/workspace',{cache:'no-store',...options})
    if(!r.ok)throw Error(r.status===409?'conflict':'storage')
    return r.json()
  }
  return {
    label:'Local SQLite',
    load:()=>request({}),
    save:(revision,data)=>request({method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,data})})
  }
}
const storeMode=document.documentElement.dataset.backend==='sqlite'?localServerStore():browserStore()
let revision=0, pending=Promise.resolve(), issue='', saving=0, timeline=[]
let historyLayout=2, historyFilter='all'
Object.assign(workspace.sources[0],{uid:'demo',persist:true})
function snapshot(){
  const saved=workspace.sources.filter(s=>s.persist)
  return {
    version:1,dirty,
    active:activeSource().persist?activeSource().uid:'demo',
    batch:activeSource().persist?batch:13,
    sources:saved.map(s=>({
      uid:s.uid,name:s.name,fields:s.fields||[],raw:s.rows?.map(r=>r.raw)||[],
      rules:s.rules,previousRules:s.previousRules,corrections:corrections.exportEdits(s)
    })),
    runs:timeline.filter(r=>saved.some(s=>s.uid===r.uid)).slice(0,100)
  }
}
function restore(data){
  if(!data)return
  if(data.version!==1||data.sources[0]?.uid!=='demo')throw Error('version')
  dirty=data.dirty
  for(const s of data.sources){
    const index=s.uid==='demo'?0:workspace.add({
      uid:s.uid,name:s.name,type:'CSV',persist:true,fields:s.fields,
      rows:mapOrders({headers:s.fields,rows:s.raw},[0,1,2])
    })
    const source=workspace.sources[index]
    source.rules=checkedRules(s.rules)
    if(s.previousRules)source.previousRules=checkedRules(s.previousRules)
    corrections.restoreEdits(source,s.corrections,dirty)
    if(s.uid===data.active)workspace.select(index)
  }
  batch=activeSource().rows?0:data.batch
  timeline=data.runs
}
function statusNote(){
  if(issue==='conflict')return 'Save paused. Another tab has newer changes. Reload to use them. Unsaved changes in this tab will be lost.'
  if(issue==='load')return 'Storage unavailable. Saves paused to protect previous work. Reload to retry.'
  if(issue)return 'Save failed. Your latest edits are only in this tab.'
  if(saving)return 'Saving…'
  return !activeSource().persist && (view<3||view===5||view===6) ? 'Temporary CSV' : storeMode.label
}
function syncStatus(){
  const el=document.getElementById('storeState')
  if(!el)return
  el.className=issue?'storageWarning':'storageMode'
  el.textContent=statusNote()
  if(issue==='save'){
    const retry=document.createElement('button')
    retry.textContent='Retry save'
    retry.onclick=()=>{issue='';saveWorkspace()}
    el.append(retry)
  }
}
function saveWorkspace(){
  if(issue)return
  const data=snapshot()
  saving++
  syncStatus()
  pending=pending.then(async()=>{
    if(issue)return
    try{revision=(await storeMode.save(revision,data)).revision}
    catch(e){issue=e.message==='conflict'?'conflict':'save'}
  }).finally(()=>{saving--;syncStatus()})
}
window.addEventListener('beforeunload',event=>{
  if(saving){event.preventDefault();event.returnValue=''}
})
function recordRun(source,event,result,values){
  const action=typeof event==='string'?event:event?.kind
  if(!['scan','import','corrected','undo','rules','monitor'].includes(action))return
  const byRule=allRules.map(rule=>result.issues.filter(r=>r.errors.includes(rule)).length)
  const run={uid:source.uid,at:Date.now(),action,batch:event.index??batch,values,rules:checkedRules(source.rules),byRule,row:event.row||null}
  if(action==='monitor')run.threshold=event.threshold
  timeline.unshift(run)
  // Keep saved and temporary budgets independent.
  let kept=0
  const persistent=new Set(workspace.sources.filter(s=>s.persist).map(s=>s.uid))
  timeline=timeline.filter(r=>persistent.has(r.uid)!==source.persist||++kept<=100)
  if(source.persist)saveWorkspace()
  return run
}
async function startApp(){
  root.textContent='Opening workspace…'
  try{
    const result=await storeMode.load()
    revision=result.revision
    restore(result.data)
  }catch{issue='load'}
  render()
}
