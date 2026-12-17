
const aiEngine={active:null,ready:false,busy:false,cacheOK:true}
let trial=null,sequence=0
const blobURL=(content,type='text/javascript')=>URL.createObjectURL(new Blob([content],{type}))
const unpack=id=>Uint8Array.from(atob($(id).textContent),c=>c.charCodeAt(0))
function cacheModel(action,value){
 return new Promise((resolve,reject)=>{
  let req=indexedDB.open('telaks-phonemes-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('acoustic')
  req.onerror=req.onblocked=()=>reject(Error('cache'))
  req.onsuccess=()=>{
   const db=req.result
   try{
    const tx=db.transaction('acoustic',action==='read'?'readonly':'readwrite')
    const store=tx.objectStore('acoustic'),k='q4-d6268189'
    const r=action==='read'?store.get(k):action==='remove'?store.delete(k):store.put(value,k)
    tx.oncomplete=()=>{resolve(r.result);db.close()};tx.onabort=tx.onerror=()=>{reject(Error('cache'));db.close()}
   }catch(e){db.close();reject(e)}
  }
 })
}
function resetAI(){
 aiEngine.active?.terminate();aiEngine.active=null
 aiEngine.ready=false;aiEngine.busy=false

 clearTimeout(aiEngine.timeout)
}
function prepareAI(file,cached=false){
 if(aiEngine.active||!trial)return
 const workerURL=blobURL(unpack('aiCore'))
 try{
  const worker=aiEngine.active=new Worker(workerURL)
  aiEngine.busy=true

  const bytes=fflate.gunzipSync(unpack('aiWasm')).buffer
  const error=message=>{
   if(aiEngine.active!==worker)return
   resetAI()
   if(cached)cacheModel('remove').catch(()=>{})
   if(trial){$('sampleAI').disabled=false;setupPanel(message)}
  }
  worker.onerror=()=>error('Analiz motoru başlatılamadı. Güncel Chrome veya Edge kullan.')
  worker.onmessage=({data})=>{
   if(aiEngine.active!==worker)return
   if(data.kind==='store'){
    aiEngine.saving=cacheModel('write',data.blob).catch(()=>{aiEngine.cacheOK=false})
    return
   }
   if(data.kind==='failed')return error(data.message)
   if(data.kind==='ready'){
    aiEngine.ready=true;aiEngine.busy=false
    
    if(trial)practiceReady()
    return
   }
   if(data.kind==='result'){
    clearTimeout(aiEngine.timeout);aiEngine.busy=false
    if(trial?.id===data.id)practiceResult(data.phones)
    return
   }
   if(!trial)return
   if(data.kind==='checking')aiStatus('Model doğrulanıyor ve açılıyor…',100)
   if(data.kind==='progress')aiStatus('Model indiriliyor · %'+data.percent,data.percent)
  }
  worker.postMessage({kind:'load',ortWasm:{bytes},artifact:file,cached},[bytes])
  aiStatus(file?'Model açılıyor…':'Modele bağlanılıyor…',0)
 }catch(e){resetAI();setupPanel('Tarayıcı analiz motorunu açamadı. Chrome veya Edge kullan.')}
 finally{setTimeout(()=>URL.revokeObjectURL(workerURL),10000)}
}
function aiStatus(message,progress){
 if(!$('aiActions'))return
 $('aiActions').innerHTML='<div class="aiProgress" role="status"><b>'+esc(message)+'</b><progress max="100" '+(progress==null?'':'value="'+progress+'"')+'></progress></div>'
}
function setupPanel(message=''){
 if(!trial)return
 $('aiActions').innerHTML=(message?'<div role="alert" class="aiError">'+esc(message)+'</div>':'')+'<div class="install"><b>@download@ İlk kullanıma hazırlık</b><p>İki dil için tek model indirilir (241 MB). Wi-Fi kullanmanı öneririz. Tarayıcıda yer varsa model saklanır.</p><div class="aiButtons"><button id="install" class="primary">@download@ Modeli indir</button><button id="pickModel">@folder-open@ Dosyadan yükle</button></div><input type="file" id="modelFile" hidden accept=".onnx"></div><div class="hint">Model kaynağı · Hugging Face / qnighy · Wav2Vec2 XLSR-53 Q4</div>'
 on('install',()=>prepareAI());on('pickModel',()=>$('modelFile').click())
 $('modelFile').onchange=e=>{if(e.target.files.length)prepareAI(e.target.files[0])}
}
function normalise(samples){
 let start=-1,end=0,peak=0,voiced=0
 const window=320,levels=[]
 for(let i=0;i+window<=samples.length;i+=window){
  let sum=0
  for(let j=i;j<i+window;j++)sum+=samples[j]*samples[j]
  const rms=Math.sqrt(sum/window)
  levels.push(rms);peak=Math.max(peak,rms)
 }
 for(let i=0;i<levels.length;i++)if(levels[i]>Math.max(.0015,peak*.055)){
  if(start===-1)start=i*window
  end=(i+1)*window;voiced++
 }
 if(peak<.003||voiced<6||start<0)throw Error('Ses çok kısa veya düşük. Mikrofona biraz yaklaş ve tekrar oku.')
 let x=samples.slice(Math.max(0,start-2400),end+3200)
 let avg=0,v=0
 for(let a of x)avg+=a
 avg/=x.length
 for(let a of x)v+=(a-avg)**2
 let sd=Math.sqrt(v/x.length)
 if(!Number.isFinite(sd)||sd<.0005)throw Error('Ses çözümlenemedi. Lütfen yeniden dene.')
 for(let i=0;i<x.length;i++)x[i]=(x[i]-avg)/sd
 return x
}


function releaseMic(t){
 clearTimeout(t.limit);clearInterval(t.timer)
 t.source?.disconnect();t.node?.disconnect()
 if(t.node?.port)t.node.port.onmessage=null
 if(t.node)t.node.onaudioprocess=null
 t.stream?.getTracks().forEach(track=>track.stop())
 t.stream=null
 t.recCtx?.close().catch(()=>{})
 t.recCtx=null;t.node=null;t.source=null;t.recording=false
}
function endPractice(t){
 releaseMic(t);silence()
 if(aiEngine.busy)resetAI()
 trial=null;$('modal').classList.remove('practiceModal')
}
function targetBox(){
 const a=trial
 $('aiTarget').innerHTML='<div class="aiKicker"><span>'+(lang==='en'?'İngilizce · UK':'Almanca')+'</span><span>'+(a.one?'Kelime çalışması':'Bölüm '+(idx+1)+' / '+lines.length)+'</span></div><div class="aiText" lang="'+lang+'">'+esc(a.text)+'</div><div class="aiRead">'+a.parts.map(v=>esc(v.tr)+esc(v.after)).join(' ')+'</div><div class="aiSample"><button id="sampleAI">@volume-2@ Örneği dinle</button>'+(a.one?'<button id="backLine">@arrow-left@ Cümleye dön</button>':'')+'</div>'
 on('sampleAI',()=>hear(a.text,.88))
 if(a.one)on('backLine',()=>{const back=a.previous;beginPractice();if(back){trial.audio=back.audio;trial.out=back.out;renderScore()}})
}
async function beginPractice(word=null){
 if(recording||requesting)return
 let previous=word&&trial?.out?{out:trial.out,audio:trial.audio}:null
 if(trial){releaseMic(trial);silence()}
 const t=trial={id:++sequence,parts:word?analyse(word):parts,text:word||lines[idx],one:!!word,previous}
 practiceSession={abort:()=>endPractice(t)}
 $('modal').classList.add('practiceModal')
 openBox('AI Telaffuz','<div id="aiTarget"></div><section id="aiActions"></section><section id="aiReport" aria-live="polite"></section><div class="privacy">@shield-check@ Sesin cihazında analiz edilir. Prova kapanınca silinir.</div>')
 targetBox()
 if(aiEngine.ready)return practiceReady()
 aiStatus('Kayıtlı model kontrol ediliyor…')
 let cached=await cacheModel('read').catch(()=>null)
 if(t!==trial)return
 if(cached)prepareAI(cached,true)
 else setupPanel()
}
on('practice',()=>beginPractice())
function practiceReady(warning=''){
 const t=trial
 if(!t)return
 $('sampleAI').disabled=false
 if($('backLine'))$('backLine').disabled=false
 $('aiActions').innerHTML=(warning?'<div class="aiError" role="alert">'+esc(warning)+'</div>':'')+
 '<div class="aiButtons"><button class="primary" id="aiMic">@mic@ '+(t.out?'Tekrar oku':'Okumaya başla')+'</button><button id="audioPick" title="En fazla 20 saniye">@upload@ Ses yükle</button>'+(t.out?'<button id="listenMine">@headphones@ Sesim</button>':'')+'</div><input type="file" id="audioIn" accept="audio/*,.wav,.mp3,.m4a,.webm,.ogg" hidden>'+
 (!t.out?'<div class="hint">Metni oku, bitirince Puanla’ya bas. En fazla 20 saniye.</div>':'')+
 (aiEngine.cacheOK?'':'<div class="hint">Tarayıcıda depolama alanı sınırlı. Model bu oturumda kullanılabilir.</div>')
 on('aiMic',startMic);on('audioPick',()=>$('audioIn').click())
 $('audioIn').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  if(file.size>12*1024*1024)return practiceReady('12 MB’tan küçük bir ses dosyası seç.')
  blockTrial();aiStatus('Ses açılıyor…')
  try{
   const b=await new OfflineAudioContext(1,1,16000).decodeAudioData(await file.arrayBuffer())
   if(t!==trial)return
   if(b.duration>20.15)return practiceReady('Tek seferde en fazla 20 saniyelik kayıt yükle.')
   analyseRecording(t,b.getChannelData(0).slice())
  }catch{if(trial===t)practiceReady('Kayıt açılamadı. WAV veya MP3 dosyası dene.')}
 }
 if(t.out)on('listenMine',async()=>{
  silence();ctx??=new AudioContext();await ctx.resume()
  if(t!==trial||t.recording||aiEngine.busy)return
  let b=ctx.createBuffer(1,t.audio.length,16000);b.copyToChannel(t.audio,0)
  src=ctx.createBufferSource();src.buffer=b;src.connect(ctx.destination);src.onended=()=>{src=null};src.start()
 })
}
function blockTrial(){
 silence()
 $('sampleAI').disabled=true
 if($('backLine'))$('backLine').disabled=true
 $('aiReport').replaceChildren()
}
async function startMic(){
 const t=trial
 blockTrial();aiStatus('Mikrofon izni bekleniyor…')
 try{
  const c=t.recCtx=new AudioContext({sampleRate:16000})
  await c.resume()
  if(t!==trial)return
  const input=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true,echoCancellation:true},video:false})
  if(t!==trial){input.getTracks().forEach(track=>track.stop());return}
  t.stream=input
  const frames=[]
  let len=0
  const finishMic=()=>{
   if(t!==trial||!t.recording)return
   releaseMic(t)
   let audio=new Float32Array(len),off=0
   for(const part of frames){audio.set(part,off);off+=part.length}
   analyseRecording(t,audio.slice(0,320000))
  }
  function ingest(frame){
   if(t!==trial||!t.recording)return
   frames.push(frame);len+=frame.length
   if(len>=320000)return finishMic()
   let level=0
   for(let i=0;i<frame.length;i++)level=Math.max(level,Math.abs(frame[i]))
   $('micBar').value=Math.min(1,level*3)
  }
  t.source=c.createMediaStreamSource(input)
  if(c.audioWorklet){
   const url=blobURL("class Capture extends AudioWorkletProcessor{constructor(){super();this.a=new Float32Array(1024);this.i=0}process(x){let f=x[0]?.[0];if(f)for(let s of f){this.a[this.i++]=s;if(this.i===1024){this.port.postMessage(this.a);this.i=0}}return true}}registerProcessor('capture',Capture)")
   try{await c.audioWorklet.addModule(url)}catch{}finally{URL.revokeObjectURL(url)}
   if(t!==trial)return
   try{t.node=new AudioWorkletNode(c,'capture');t.node.port.onmessage=e=>ingest(e.data)}catch{}
  }
  if(!t.node){
   t.node=c.createScriptProcessor(1024,1,1)
   t.node.onaudioprocess=e=>ingest(e.inputBuffer.getChannelData(0).slice())
  }
  t.source.connect(t.node);t.node.connect(c.destination)
  t.recording=true
  $('aiActions').innerHTML='<div class="micRow"><span><i></i> Dinliyorum</span><progress id="micBar" max="1" value="0"></progress><b id="micTime">0:00</b></div><div class="aiButtons"><button id="grade" class="primary">@square@ Puanla</button><button id="cancelMic">İptal</button></div>'
  on('grade',finishMic);on('cancelMic',()=>{releaseMic(t);practiceReady();if(t.out)renderScore()})
  input.getAudioTracks()[0].onended=finishMic
  t.timer=setInterval(()=>{if($('micTime'))$('micTime').textContent=time(len/16000)},250)
  t.limit=setTimeout(finishMic,20500)
 }catch(e){
  releaseMic(t)
  if(t===trial)practiceReady(e.name==='NotAllowedError'?'Mikrofon izni verilmedi. İzinleri kontrol et veya bir ses dosyası yükle.':'Mikrofon açılamadı. Başka bir cihaz veya ses dosyası dene.')
 }
}
function analyseRecording(t,audio){
 if(t!==trial)return
 try{
  let x=normalise(audio)
  t.pending=audio
  aiStatus('Yapay zekâ konuşma seslerini karşılaştırıyor…')
  aiEngine.busy=true
  aiEngine.timeout=setTimeout(()=>{if(t===trial&&aiEngine.busy){resetAI();setupPanel('Analiz zaman aşımına uğradı. Daha kısa bir kayıtla dene.')}},100000)
  aiEngine.active.postMessage({kind:'score',id:t.id,audio:x},[x.buffer])
 }catch(e){practiceReady(e.message)}
}
function practiceResult(phones){
 const t=trial
 const out=estimate(t.parts,phones,lang)
 if(!out)return practiceReady('Net bir konuşma algılanamadı. Daha sessiz bir ortamda yeniden dene.')
 t.out=out;t.audio=t.pending;t.pending=null
 renderScore()
}
function renderScore(){
 const t=trial,{score,items}=t.out
 practiceReady()
 const flagged=items.filter(w=>w.flag||w.weak)
 const tone=score>=85?'ok':score>=60?'warn':'low'
 $('aiReport').innerHTML='<section class="aiSummary '+tone+'"><div class="gauge" style="--score:'+score+'%"><strong>'+score+'</strong><small>/ 100</small></div><div><b>Telaffuz puanın</b><div>'+(flagged.length?flagged.length+' kelimeyi tekrar çalış':'Tüm kelimeler hedefe yakın')+'</div><div class="hint">'+items.length+' kelime · Tahmini sonuç</div></div></section><div class="hint" style="margin-bottom:7px">Ayrıntılar için bir kelimeye dokun.</div><div id="wordChips">'+items.map((w,i)=>'<button class="'+(w.missing?'low':w.flag||w.weak?'warn':'ok')+'" data-chip="'+i+'" title="'+w.score+' / 100">'+esc(w.w)+'</button>').join(' ')+'</div>'+
 '<h3>'+(flagged.length?'Tekrar çalış':'Kelime ayrıntıları')+'</h3><div id="wordRows"></div>'+
 (!t.one&&idx<lines.length-1?'<button id="nextPractice">Sonraki bölüme geç @arrow-right@</button>':'')+
 '<details class="aiNote"><summary>Puan nasıl hesaplanıyor?</summary>Modelin duyduğu konuşma sesleri hedef seslerle sırayla eşleştirilir. Eksik, ek ve farklı sesler kelime puanını düşürür. Genel puan kelime puanlarının ortalamasıdır. Türkçe yazımlar yaklaşıktır. Aksan, gürültü veya kısa kelimeler yanlış uyarılara yol açabilir. Bu bir pratik puanıdır.</details>'
 function rows(ids){
  $('wordRows').innerHTML=ids.map(i=>{
   let w=items[i],label=w.missing?'Duyulmadı':w.weak?'Belirsiz':w.flag?'Tekrar çalış':'Hedefe yakın'
   return '<article class="wordItem"><div class="wordTop"><strong>'+esc(w.w)+'</strong><span class="'+(w.missing?'low':w.flag||w.weak?'warn':'ok')+'">'+label+' · '+w.score+'/100</span></div><div class="wordRead">'+esc(w.tr)+' <span>/'+esc(w.ipa)+'/</span></div><p>'+esc(explain(w))+'</p><div class="aiButtons"><button data-say="'+i+'" title="Doğru okunuşu dinle">@volume-2@ Dinle</button><button data-slow="'+i+'">@turtle@ Yavaş</button>'+(!t.one?'<button data-drill="'+i+'">@mic@ Tek çalış</button>':'')+'</div></article>'
  }).join('')
 }
 const initial=items.map((_,i)=>i).filter(i=>!flagged.length||items[i].flag||items[i].weak)
 rows(initial)
 $('aiReport').onclick=e=>{
  const b=e.target.closest('button')
  if(!b||t!==trial)return
  const d=b.dataset
  if(d.chip!=null){
   const same=b.classList.contains('chosen')
   $('wordChips').querySelectorAll('button').forEach(el=>el.classList.remove('chosen'))
   if(!same)b.classList.add('chosen')
   $('aiReport').querySelector('h3').textContent=same&&flagged.length?'Tekrar çalış':'Kelime ayrıntıları'
   rows(same?initial:[Number(d.chip)])
   return
  }
  if(d.drill!=null)return beginPractice(items[d.drill].w)
  if(d.say!=null||d.slow!=null){silence();return hear(items[d.say??d.slow].w,d.slow!=null?.58:.93)}
  if(b.id==='nextPractice'){jump(idx+1);beginPractice()}
 }
 $('modal').scrollTop=0
}
window.addEventListener('pagehide',()=>{if(trial)releaseMic(trial);resetAI()})

