// Shared by the browser, the worker and the command-line runner.
function createBenchmark({readCsv,mapOrders,scan}) {
  const sizes=[500,2500,5000,10000], samples=11
  function fixture(size,percent){
    if(!sizes.includes(size)||![0,2,10].includes(percent))throw Error('Unsupported test profile.')
    const lines=['order_id,customer_id,amount'],expected=[]
    const kinds=['Duplicate order','Unknown customer','Invalid amount','Invalid order ID']
    for(let i=1;i<=size;i++){
      const fields=[100000+i,1+i%100,((730+(i*371)%18000)/100).toFixed(2)]
      if(percent&&i%(100/percent)===0){
        const kind=expected.length%4
        if(kind===0)fields[0]--
        if(kind===1)fields[1]=101
        if(kind===2)fields[2]='-'+fields[2]
        if(kind===3)fields[0]=''
        expected.push({row:i,reason:kinds[kind]})
      }
      lines.push(fields.join(','))
    }
    const text=lines.join('\n')
    const load=()=>mapOrders(readCsv(text),[0,1,2])
    const rows=load()
    const verify=result=>{
      if(result.issues.length!==expected.length||result.clean.length+expected.length!==size||
        result.issues.some((r,i)=>r.row!==expected[i].row||r.errors.length!==1||r.errors[0]!==expected[i].reason))
        throw Error('The scanner returned unexpected rows or reasons. Results discarded.')
    }
    return {size,flagged:expected.length,validate:()=>scan(rows),csv:()=>scan(load()),verify}
  }
  function summarizeTimes(series,size){
    const sorted=series.map(t=>t.elapsed/t.repeats).sort((a,b)=>a-b)
    if(!sorted.length||sorted.some(t=>!Number.isFinite(t)||t<=0))throw Error('Timer resolution too low. Try a different browser.')
    const median=sorted[Math.floor(sorted.length/2)]
    return {median,low:sorted[0],high:sorted.at(-1),perSecond:Math.round(size*1000/median),series}
  }
  function measure(fn,verify){
    // Group very fast passes to reduce the effect of coarse browser clocks.
    let repeats=0,elapsed=0,result
    const start=performance.now()
    do{
      result=fn()
      repeats++
      elapsed=performance.now()-start
    }while(elapsed<8&&repeats<2048)
    verify(result)
    return {elapsed,repeats}
  }
  async function run(percent,onProgress=()=>{},yieldTask=()=>{}){
    const results=[]
    for(const size of sizes){
      const f=fixture(size,percent), data={validate:[],csv:[]}
      for(let warm=0;warm<3;warm++){
        f.verify(f.validate())
        f.verify(f.csv())
      }
      for(let i=0;i<samples;i++){
        for(const mode of i%2?['csv','validate']:['validate','csv']){
          data[mode].push(measure(f[mode],f.verify))
          await yieldTask()
        }
        onProgress({size,done:results.length*samples+i+1,total:sizes.length*samples})
      }
      results.push({size,flagged:f.flagged,validate:summarizeTimes(data.validate,size),csv:summarizeTimes(data.csv,size)})
    }
    return {percent,at:new Date().toISOString(),samples,results}
  }
  function serialize(report){
    const lines=['completed_utc,error_percent,orders,flagged,mode,sample,repetitions,elapsed_ms,ms_per_batch,median_ms,orders_per_second']
    for(const r of report.results){
      for(const mode of ['validate','csv']){
        const m=r[mode]
        m.series.forEach(({elapsed,repeats},i)=>lines.push([report.at,report.percent,r.size,r.flagged,mode,i+1,repeats,
          elapsed.toFixed(6),(elapsed/repeats).toFixed(6),m.median.toFixed(6),m.perSecond].join(',')))
      }
    }
    return lines.join('\r\n')+'\r\n'
  }
  return {fixture,run,serialize,summarizeTimes,sizes,samples}
}
if(typeof module!=='undefined'&&module.exports){
  const bench=createBenchmark({...require('./engine'),...require('./import')})
  module.exports=bench
  if(require.main===module){
    const percent=Number(process.argv[2]??2)
    bench.run(percent).then(report=>process.stdout.write(bench.serialize(report))).catch(e=>{
      console.error(e.message)
      process.exitCode=1
    })
  }
}
