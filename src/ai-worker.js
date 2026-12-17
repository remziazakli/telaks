
// Runs inside a dedicated worker alongside ONNX Runtime Web.
{
const url='https://huggingface.co/qnighy/wav2vec2-xlsr-53-espeak-cv-ft-ONNX/resolve/d2987af7ae07d53eafee15dc7190479062faa1e8/onnx/model_q4.onnx'
const digest='d6268189f919b7eeecff55512d433fc704c12247537318d906a07698ff77cf70'
const total=241430967
const vocab=~vocab~
let model
async function prepare({ortWasm,artifact,cached}){
 const ORT=ortLib

 ORT.env.wasm.numThreads=1
 ORT.env.wasm.proxy=false
 ORT.env.wasm.wasmBinary=ortWasm.bytes
 ORT.env.logLevel='error'
 let data
 if(artifact){
  if(artifact.size!==total)throw Error('Dosya boyutu beklenenden farklı. TELAKS modelini seç.')
  data=new Uint8Array(await artifact.arrayBuffer())
 }else{
  let response=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(360000)})
  if(!response.ok)throw Error('Model indirilemedi. Bağlantını kontrol et veya ONNX dosyasını seç.')
  const reader=response.body.getReader()
  let offset=0,prev=-1
  data=new Uint8Array(total)
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   data.set(value,offset);offset+=value.length
   let percent=Math.floor(100*offset/total)
   if(percent!==prev){prev=percent;postMessage({kind:'progress',percent})}
  }
  if(offset!==total)throw Error('Model indirmesi yarıda kaldı. Tekrar dene.')
 }
 postMessage({kind:'checking'})
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
 if(hash!==digest)throw Error('Model doğrulanamadı. Resmî TELAKS modelini yeniden indir.')
 if(!cached)postMessage({kind:'store',blob:new Blob([data])})
 model=await ORT.InferenceSession.create(data,{executionProviders:['wasm'],graphOptimizationLevel:'all',enableCpuMemArena:false,enableMemPattern:false})
 return ORT
}
let ort
async function recognise(audio){
 const x=new ort.Tensor('float32',audio,[1,audio.length])
 const {logits}=await model.run({input_values:x})
 const [,frames,n]=logits.dims,v=logits.data
 const phones=[]
 let last=-1
 for(let i=0;i<frames;i++){
  let k=i*n,id=0
  for(let j=1;j<n;j++)if(v[k+j]>v[k+id])id=j
  if(id>3){
   let sum=0
   for(let j=0;j<n;j++)sum+=Math.exp(v[k+j]-v[k+id])
   if(last!==id)phones.push({p:vocab[id],t:i*.02,c:1/sum})
   else phones.at(-1).c=Math.max(phones.at(-1).c,1/sum)
  }
  last=id
 }
 x.dispose();logits.dispose()
 return phones
}
self.onmessage=async({data})=>{
 try{
  if(data.kind==='load'){ort=await prepare(data);postMessage({kind:'ready'})}
  else if(data.kind==='score'){let phones=await recognise(data.audio);postMessage({kind:'result',phones,id:data.id})}
 }catch(error){
  console.error('TELAKS AI',String(error).slice(0,300))
  const msg=error.message||''
  postMessage({kind:'failed',message:/^(Model |Dosya |TELAKS )/.test(msg)?msg:'Model çalıştırılamadı. Bağlantıyı ve boş belleği kontrol et. Güncel Chrome veya Edge ile yeniden dene.'})
 }
}
}

