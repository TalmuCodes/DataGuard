importScripts('engine.js','import.js','benchmark.js')
self.onmessage=async e=>{
  try{
    const runner=createBenchmark({scan,readCsv,mapOrders})
    const report=await runner.run(e.data,progress=>postMessage({progress}))
    postMessage({report})
  }catch(e){
    postMessage({error:e.message})
  }
}
