
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const time=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
const pad=n=>String(n).padStart(2,'0')
const samples=[
 {id:'uk',lang:'en',title:'İş görüşmesi',text:"Good morning, thank you for having me today.\nI'm excited to be here and tell you about my work.\nI studied electrical engineering in London.\nLast year, I built a small robot with a friend.\nI designed the circuit and wrote the code in C.\nAt first, the motor stopped whenever the battery was low.\nWe fixed the problem by changing the power supply.\nI would love to bring that experience to your team."},
 {id:'de',lang:'de',title:'Kendini tanıtma',text:"Guten Morgen, vielen Dank für die Einladung.\nIch freue mich, heute hier zu sein.\nIch studiere Elektrotechnik in Berlin.\nIn meiner Freizeit lese ich gern und spiele Gitarre.\nLetztes Jahr habe ich mit einem Freund einen Roboter gebaut.\nIch habe die Software geschrieben.\nBei Ihnen möchte ich mehr über Elektronik lernen.\nHaben Sie noch Fragen an mich?"},
 {id:'cafe',lang:'en',title:'Kafede sipariş',text:"Hello, could I have a cup of tea, please?\nDo you have any oat milk?\nI'll have a slice of lemon cake as well.\nHow much is that altogether?\nCan I pay by card?\nThank you, have a lovely day!"},
 {id:'train',lang:'de',title:'Tren istasyonunda',text:"Guten Tag, ich möchte eine Fahrkarte nach Hamburg kaufen.\nWann fährt der nächste Zug ab?\nMuss ich umsteigen?\nVon welchem Gleis fährt der Zug?\nVielen Dank für Ihre Hilfe!"}]
const defaults={id:'uk',last:{en:'uk',de:'de'},mode:'dual',groups:true,pauses:true,stress:false,speed:1,width:92,size:0,mirror:true,delay:3}
let saved={}
try{saved=JSON.parse(localStorage.getItem('telaks1'))||{}}catch{}
const settings={...defaults,...saved.settings}
for(let d of samples)d.marks=saved.marks?.[d.id]||{}
let docs=saved.docs||[],all=()=>[...docs,...samples],doc,lines=[],idx=0,offset=0,timings=[],duration=0,parts=[],playing=false,tick=0,lastTick=0,recording=false,stream,rec,startTime,requesting=false,reviewURL,practiceSession,toast
function notify(msg){
 clearTimeout(toast);$('notice').textContent=msg;$('notice').hidden=false
 toast=setTimeout(()=>$('notice').hidden=true,3600)
}
function save(){
 try{localStorage.setItem('telaks1',JSON.stringify({settings,docs,marks:Object.fromEntries(samples.map(d=>[d.id,d.marks]))}));return true}
 catch{notify('Tarayıcıda saklama alanı yok. Değişiklikler yalnızca bu oturumda kalacak.');return false}
}
function openBox(title,body){
 stopPlay();silence()
 $('dialogtitle').textContent=title;$('content').innerHTML=body
 if(!$('modal').open)$('modal').showModal()
 $('modal').scrollTop=0
}
function closeBox(){$('modal').close()}
on('close',closeBox)
$('modal').onclose=()=>{
 if(reviewURL){URL.revokeObjectURL(reviewURL);reviewURL=null}
 if(practiceSession){practiceSession.abort();practiceSession=null}
 $('content').replaceChildren()
}
function updateTimes(){
 let t=0
 timings=lines.map(l=>{let start=t,count=l.match(tokenRE).length
  t+=(count*60/125+.48+(l.match(/[,;:]/g)||[]).length*.25)/settings.speed
  return {start,end:t,n:count}
 })
 duration=t
 $('length').textContent=time(t)
 $('stats').textContent=lines.length+' bölüm  ·  '+timings.reduce((a,b)=>a+b.n,0)+' kelime  ·  Yaklaşık '+time(t)
 $('speed').innerHTML=Number(settings.speed.toFixed(2)).toLocaleString('tr-TR')+'× @chevron-down@'
}
function loadDoc(id){
 if(recording||requesting)return
 stopPlay();silence()
 doc=all().find(d=>d.id===id)||samples[0]
 selectVoice(doc.lang)
 settings.id=doc.id;settings.last[lang]=doc.id
 doc.marks??={}
 lines=splitText(doc.text)
 $('heading').textContent=doc.title
 $('n').textContent=lines.length
 $('lines').innerHTML=lines.map((l,i)=>'<div class="row"><span class="num">'+pad(i+1)+'</span><button class="line" lang="'+lang+'" data-jump="'+i+'">'+esc(l)+'</button><button title="Bu bölümü dinle" data-audio="'+i+'">@volume-2@</button></div>').join('')
 $('en').classList.toggle('on',lang==='en');$('de').classList.toggle('on',lang==='de')
 $('en').setAttribute('aria-pressed',lang==='en');$('de').setAttribute('aria-pressed',lang==='de')
 updateTimes();idx=0;offset=0;show();save()
}
function lineMarkup(tr){
 return parts.map((v,i)=>{
  let marked=doc.marks[idx+'_'+i],t=esc(v.tr)
  if(settings.stress&&v.stress>=0)t=esc(v.tr.slice(0,v.stress))+'<u>'+esc(v.tr.slice(v.stress,v.stress+v.len))+'</u>'+esc(v.tr.slice(v.stress+v.len))
  let reading=tr?!marked:marked
  let title=v.w+' · '+v.tr+'  /'+v.ipa+'/  ·  '+(reading?'Orijinali göster':'Okunuşu göster')
  return (settings.groups&&v.link?'<span class="group">':'')+esc(v.before)+'<button class="piece'+(marked?' marked':'')+'" title="'+esc(title)+'" data-word="'+i+'">'+(reading?t:esc(v.w))+'</button>'+(settings.groups&&v.linkEnd?'</span>':'')+esc(v.after)+(settings.pauses&&v.pause&&!tr?'<span class="pause">'+(v.pause===2?'//':'/')+'</span>':'')
 }).join(' ')
}
function fitGroups(){
 for(let g of $('prompt').querySelectorAll('.group'))g.style.whiteSpace=''
 for(let g of $('prompt').querySelectorAll('.group'))if(g.getBoundingClientRect().width>$('prompt').clientWidth-12)g.style.whiteSpace='normal'
}
window.addEventListener('resize',fitGroups)
document.fonts.ready.then(fitGroups)
function show(){
 parts=analyse(lines[idx])
 $('words').innerHTML=lineMarkup(settings.mode==='reading')
 $('sounds').innerHTML=settings.mode==='dual'?lineMarkup(true):''
 $('prompt').style.fontSize=settings.size?settings.size+'px':''
 $('prompt').style.setProperty('--width',settings.width+'%')
 fitGroups()
 $('feed').style.transform=settings.mirror?'scaleX(-1)':'none'
 for(let key of ['original','dual','reading','groups','pauses']){
  let on=key===settings.mode||settings[key]===true
  $(key).classList.toggle('on',on);$(key).setAttribute('aria-pressed',on)
 }
 document.querySelector('.row.selected')?.classList.remove('selected')
 $('lines').children[idx].classList.add('selected')
 $('prev').disabled=false
 $('next').disabled=idx===lines.length-1
 if(!recording)$('position').innerHTML='<strong>'+pad(idx+1)+'</strong><em>/</em>'+pad(lines.length)
 updateClock()
}
function updateClock(){
 $('elapsed').textContent=time(offset);$('seek').value=offset/duration*1000
 $('seek').style.setProperty('--pos',offset/duration*100+'%')
 if(recording&&startTime)$('position').innerHTML='<i></i> '+time((performance.now()-startTime)/1000)
 let t=timings[idx],j=Math.min(parts.length-1,Math.floor(parts.length*(offset-t.start)/(t.end-t.start)))
 for(let el of $('prompt').querySelectorAll('.piece'))el.classList.toggle('current',playing&&Number(el.dataset.word)===j)
}
function moveTo(s){
 offset=Math.min(duration,Math.max(0,s))
 let k=timings.findIndex(x=>x.end>offset)
 if(k<0)k=lines.length-1
 if(k!==idx){idx=k;show()}else updateClock()
}
function jump(i){silence();moveTo(timings[Math.max(0,Math.min(lines.length-1,i))].start)}
function stopPlay(){
 playing=false;cancelAnimationFrame(tick);$('play').innerHTML='@play@';$('play').title='Provayı başlat'
 if(timings.length)updateClock()
}
function run(){
 silence()
 if(playing)return stopPlay()
 if(offset>=duration)moveTo(0)
 playing=true;lastTick=performance.now()
 $('play').innerHTML='@pause@';$('play').title='Provayı duraklat'
 function frame(t){
  if(!playing)return
  moveTo(offset+Math.max(0,t-lastTick)/1000);lastTick=t
  if(offset>=duration){
   stopPlay()
   if(recording)notify('Metin bitti. Kaydı sonlandırmak için Durdur’a bas.')
   return
  }
  tick=requestAnimationFrame(frame)
 }
 tick=requestAnimationFrame(frame)
}
$('prompt').onclick=e=>{
 let x=e.target.closest('[data-word]')
 if(!x)return
 let k=idx+'_'+x.dataset.word
 if(doc.marks[k])delete doc.marks[k];else doc.marks[k]=true
 show();save()
}
$('lines').onclick=e=>{
 let b=e.target.closest('button')
 if(!b||recording)return
 stopPlay();jump(Number(b.dataset.jump??b.dataset.audio))
 if(b.hasAttribute('data-audio'))hear(lines[idx])
 if($('stage').getBoundingClientRect().top<0)$('stage').scrollIntoView({block:'start',behavior:'smooth'})
}
on('prev',()=>jump(idx-1));on('next',()=>jump(idx+1));on('play',run)
on('listen',()=>hear(lines[idx]))
$('seek').oninput=()=>{silence();moveTo(Number($('seek').value)*duration/1000)}
for(let k of ['original','reading','dual','pauses','groups'])on(k,()=>{
 if(['groups','pauses'].includes(k))settings[k]=!settings[k]
 else settings.mode=k
 show();save()
})
for(let l of ['en','de'])on(l,()=>{if(l!==lang)loadDoc(settings.last[l])})
on('studio',()=>window.scrollTo({top:0,behavior:'smooth'}))
function preferences(){
 openBox('Stüdyo ayarları','<label for="rate">Okuma ve dinleme hızı · <span id="rv"></span></label><input id="rate" type="range" min="0.5" max="1.5" step=".05" value="'+settings.speed+'"><label for="fs">Yazı boyutu · <span id="fv"></span></label><input id="fs" type="range" min="16" max="54" value="'+(settings.size||Math.round(parseFloat(getComputedStyle($('prompt')).fontSize)))+'"><label for="width">Metin genişliği · <span id="wv"></span></label><input type="range" id="width" min="55" max="99" value="'+settings.width+'"><label><input type="checkbox" id="stress"> Vurgulu ünlülerin altını çiz</label><label><input type="checkbox" id="mirror"> Kamera önizlemesini aynala</label><label for="delay">Kayıt öncesi geri sayım</label><select id="delay"><option value="3">3 saniye</option><option value="5">5 saniye</option><option value="0">Kapalı</option></select><div class="actions"><button id="reset">Varsayılanlar</button><button class="primary" id="apply">Tamam</button></div>')
 for(let k of ['stress','mirror'])$(k).checked=settings[k]
 $('delay').value=settings.delay
 function display(){
  $('rv').textContent=Number($('rate').value).toLocaleString('tr-TR')+'×'
  $('fv').textContent=settings.size?settings.size+' px':'Otomatik'
  $('wv').textContent=$('width').value+'%'
 }
 display()
 for(let [el,key] of Object.entries({rate:'speed',fs:'size',width:'width',delay:'delay',stress:'stress',mirror:'mirror'}))$(el).oninput=()=>{
  let progress=offset/duration
  settings[key]=$(el).type==='checkbox'?$(el).checked:Number($(el).value);display();updateTimes();offset=progress*duration;show();save()
 }
 on('reset',()=>{for(let k of ['speed','size','width','delay','stress','mirror'])settings[k]=defaults[k];updateTimes();jump(idx);show();save();preferences()})
 on('apply',closeBox)
}
for(let k of ['prefs','speed','font'])on(k,preferences)


function editor(edit=false){
 let orig=edit?doc:null
 openBox(edit?'Metni düzenle':'Yeni metin','<label for="title">Başlık</label><input id="title" maxlength="80" placeholder="Örneğin, proje sunumum"><label for="language">Metnin dili</label><select id="language"><option value="en">İngilizce · Birleşik Krallık</option><option value="de">Almanca · Almanya</option></select><div class="actions"><label for="text">Konuşma metni</label><button id="import">@upload@ Word veya TXT</button></div><input type="file" hidden id="file" accept=".docx,.txt"><textarea id="text" placeholder="Metni buraya yapıştır. Her satır yeni bir bölümden başlar."></textarea><div class="hint" id="counter"></div><div id="warn" class="err" role="alert"></div><div class="actions"><button id="cancel">İptal</button><button id="submit" class="primary">@check@ '+(edit&&!docs.includes(doc)?'Kopyasını kaydet':'Kaydet ve aç')+'</button></div>')
 $('language').value=lang;$('title').value=orig?.title||'';$('text').value=orig?.text||''
 const counter=()=>$('counter').textContent=$('text').value.length.toLocaleString('tr')+' / 30.000 karakter'
 $('text').oninput=counter;counter()
 on('cancel',closeBox);on('import',()=>$('file').click())
 $('file').onchange=async e=>{
  let f=e.target.files[0],area=$('text')
  if(!f)return
  try{
   if(f.size>15*1024*1024)throw Error('15 MB’tan küçük bir dosya seç.')
   let value
   if(/\.txt$/i.test(f.name))value=await f.text()
   else if(/\.docx$/i.test(f.name)){
    const a=new Uint8Array(await f.arrayBuffer())
    const xml=fflate.unzipSync(a,{filter:x=>x.name==='word/document.xml'&&x.originalSize<=8e6})['word/document.xml']
    if(!xml||xml.length>8e6)throw Error('Word belgesi okunamadı veya çok büyük.')
    let dom=new DOMParser().parseFromString(decoder.decode(xml),'application/xml')
    value=Array.from(dom.getElementsByTagNameNS('*','p'),p=>Array.from(p.getElementsByTagNameNS('*','t'),n=>n.textContent).join('')).join('\n')
   }else throw Error('DOCX veya TXT seç.')
   if(area!==$('text'))return
   if(!value.trim())throw Error('Dosyada okunabilir metin yok.')
   area.value=value;$('warn').textContent='';counter()
   if(!$('title').value)$('title').value=f.name.replace(/\.[^.]*$/,'').slice(0,80)
  }catch(err){if(area===$('text'))$('warn').textContent=err.message&&/[çğıöşü]/i.test(err.message)?err.message:'Dosya okunamadı. Metni yapıştırmayı dene.'}
 }
 on('submit',()=>{
  let text=$('text').value.trim(),l=$('language').value
  if(!text.match(tokenRE)||text.length>30000||text.match(/\S{101}/)||splitText(text).length>1200){
   $('warn').textContent='1–30.000 karakter ve en çok 1.200 bölüm kullan. Çok uzun sözcükleri böl.';return
  }
  let id=orig&&docs.includes(orig)?orig.id:Date.now().toString(36)
  let title=$('title').value.trim()||text.slice(0,42)
  if(orig&&orig.id===id&&l!==orig.lang)settings.last[orig.lang]=orig.lang==='en'?'uk':'de'
  docs=[{title,text,id,lang:l,marks:orig?.text===text&&orig.lang===l?orig.marks:{}}].concat(docs.filter(d=>d.id!==id))
  closeBox();loadDoc(id)
 })
}
on('edit',()=>editor(true));on('new',()=>editor())
function library(){
 openBox('Metinlerim','<p>Metinler bu tarayıcıda saklanır. Kendi metnini ekleyebilir veya bir örnek seçebilirsin.</p><button class="primary" id="add">@plus@ Yeni metin</button>'+all().map(d=>'<div class="item"><div><strong>'+esc(d.title)+'</strong><div class="hint">'+(d.lang==='en'?'İngilizce (UK)':'Almanca')+(docs.includes(d)?'':' · Örnek')+'</div></div><button data-open="'+d.id+'">Aç</button>'+(docs.includes(d)?'<button data-remove="'+d.id+'" title="Sil">@trash-2@</button>':'')+'</div>').join(''))
 on('add',()=>editor())
 document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{closeBox();loadDoc(b.dataset.open)})
 document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{
  const id=b.dataset.remove,d=docs.find(x=>x.id===id)
  if(!confirm('“'+d.title+'” metni silinsin mi?'))return
  docs=docs.filter(x=>x.id!==id)
  if(settings.last[d.lang]===id)settings.last[d.lang]=d.lang==='en'?'uk':'de'
  if(doc.id===id)loadDoc(settings.last[lang])
  save();library()
 })
}
on('library',library)
on('about',()=>$('info').showModal());on('closeinfo',()=>$('info').close())
on('help',()=>{
 openBox('TELAKS nasıl kullanılır?', '<details open><summary>Metin ve okunuş</summary><p>Yeni metin ile İngilizce veya Almanca metnini yapıştır ya da Word veya TXT dosyası seç. Dil düğmeleri o dilde açtığın son metne geçer. Uzun cümleler bölümlere ayrılır.</p><p>Bir kelimeye dokunarak sadece o kelimenin yazımı ile okunuşunu değiştir. Tekrar dokunarak geri al. Bilgisayarda imleci üzerinde bekletirsen fonetik yazımını da görürsün.</p><p>Çerçevedeki kelimeleri birlikte oku. Örneğin <b>in C → in sii</b>. <b>/</b> kısa durak, <b>//</b> bölüm sonu. Bunlar otomatik önerilerdir. Ayarlardan vurguyu açabilirsin.</p></details><details><summary>Türkçe işaretler ve ses</summary><p>Okunuşlar yaklaşık bir rehberdir. Çift ünlüyü uzat. İngilizce <b>book</b> kısa “buk”, <b>food</b> uzun “fuud” olur. “th” için dil ucunu dişlerine yaklaştır, “w” için dudaklarını yuvarla. Almanca “ich”teki h sesini dilinin ortasını damağına yaklaştırarak çıkar. Özel adları, sayıları ve bağlama göre değişen sözcükleri Dinle ile kontrol et.</p><p>İngilizce okunuşlarda Britanya’nın Received Pronunciation (RP) modeli kullanılır. Dinle, cihazındaki yerel en-GB veya de-DE sesini kullanır. Uygun ses yoksa yerleşik eSpeak NG devreye girer.</p></details><details><summary>Prova ve kayıt</summary><p>Oynat, tahmini okuma hızına göre metni ilerletir. Hızı ayarlayabilir veya oklarla kendin geçebilirsin. Kamera açılınca yazı üstte görünür. Kaydet, seçili bölümden itibaren video ve ses alır. Yazılar videoya girmez. Metin bitince Durdur’a bas. Oynatmayı duraklatmak video kaydını durdurmaz.</p><p>Videolar bu tarayıcıda saklanır. Kaybetmemek için indir. Sesli prova isteğe bağlıdır ve tarayıcının çevrimiçi ses tanımasını kullanabilir.</p></details><details><summary>Klavye</summary><p>Boşluk · Başlat veya duraklat<br>← → · Bölüm değiştir<br>F · Tam ekran<br>Esc · Tam ekrandan çık</p></details><button id="more">Lisanslar</button>')
 on('more',()=>$('info').showModal())
})
document.addEventListener('fullscreenchange',()=>{
 if(!document.fullscreenElement&&!recording&&document.body.classList.contains('focus'))focusMode(false)
})
function focusMode(open){
 if(open&&!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{})
 if(!open&&document.fullscreenElement)document.exitFullscreen?.().catch(()=>{})
 document.body.classList.toggle('focus',open)
 $('expand').innerHTML=open?'@minimize@':'@maximize@'
 $('expand').title=open?'Stüdyoya dön':'Tam ekran'
 fitGroups()
 if(!open&&stream&&!recording)stopCamera()
}
on('expand',()=>focusMode(!document.body.classList.contains('focus')))
function stopCamera(){
 stream?.getTracks().forEach(t=>t.stop());stream=null
 $('feed').srcObject=null;$('feed').hidden=true
 $('stage').classList.remove('cam');$('camera').classList.remove('on');$('camera').title='Kamerayı aç'
}
async function camera(){
 if(stream)return true
 if(requesting)return false
 requesting=true;stopPlay();silence()
 $('camera').disabled=$('record').disabled=true
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error()
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:{echoCancellation:true,noiseSuppression:true}})
  $('feed').srcObject=stream;$('feed').hidden=false
  $('stage').classList.add('cam');$('camera').classList.add('on');$('camera').title='Kamerayı kapat'
  stream.getTracks().forEach(t=>t.onended=()=>{
   if(recording)finish()
   stopCamera();notify('Kamera veya mikrofon bağlantısı kesildi.')
  })
  focusMode(true);return true
 }catch(e){stopCamera();notify(e.name==='NotAllowedError'?'Kamera ve mikrofon izni verilmedi. Site izinlerini kontrol et.':'Kamera veya mikrofon açılamadı. Cihazı ve izinlerini kontrol et.');return false}
 finally{requesting=false;$('camera').disabled=$('record').disabled=false}
}
on('camera',()=>{if(stream){stopCamera();focusMode(false)}else camera()})
let db,ram=new Map()
function storeVideo(method,arg){
 return new Promise((resolve,reject)=>{
  if(!db)return reject()
  let tx=db.transaction('clips',method==='getAll'?'readonly':'readwrite'),req=tx.objectStore('clips')[method](arg)
  tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=reject
 })
}
try{
 let req=indexedDB.open('telaks-v1',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('clips',{keyPath:'id'})
 req.onsuccess=()=>db=req.result
}catch{}
function review(clip){
 openBox('Kaydı izle','<video controls playsinline id="preview"></video><p>'+esc(clip.title)+' · '+time(clip.seconds)+' · '+(clip.blob.size/1048576).toFixed(1)+' MB</p>'+(ram.has(clip.id)?'<p class="err">Tarayıcıya kaydedilemedi. Sayfayı kapatmadan önce indir.</p>':'<p class="hint">Bu tarayıcıda Kayıtlarım bölümüne kaydedildi.</p>')+'<div class="actions"><button id="back">Kayıtlarım</button><button id="download" class="primary">@download@ '+clip.ext.toUpperCase()+' indir</button></div>')
 reviewURL=URL.createObjectURL(clip.blob);$('preview').src=reviewURL
 on('download',()=>{let a=document.createElement('a');a.href=reviewURL;a.download='TELAKS-'+clip.id+'.'+clip.ext;a.click()})
 on('back',()=>{URL.revokeObjectURL(reviewURL);reviewURL=null;gallery()})
}
async function gallery(){
 let clips=[...ram.values(),...await storeVideo('getAll').catch(()=>[])]
 clips.sort((a,b)=>b.id-a.id)
 openBox('Kayıtlarım',clips.length?clips.map((c,i)=>'<div class="item"><div><b>'+esc(c.title)+'</b><div class="hint">'+new Date(c.id).toLocaleString('tr-TR')+' · '+time(c.seconds)+' · '+c.ext.toUpperCase()+'</div></div><button data-review="'+i+'">İzle</button><button title="Kaydı sil" data-delete="'+i+'">@trash-2@</button></div>').join(''):'<p>Henüz kayıt yok. Stüdyoda Kaydet’e bastığında videolarını burada görebilirsin.</p>')
 document.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>review(clips[b.dataset.review]))
 document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{
  if(!confirm('Video kalıcı olarak silinsin mi?'))return
  let c=clips[b.dataset.delete]
  if(ram.has(c.id))ram.delete(c.id);else await storeVideo('delete',c.id).catch(()=>notify('Kayıt silinemedi.'))
  gallery()
 })
}
on('records',gallery)
let clockID,countID
function lock(b){
 recording=b;document.body.classList.toggle('busy',b)
 for(let id of ['camera','expand','speed','font','listen'])$(id).disabled=b
 $('record').classList.toggle('live',b);$('record').innerHTML=b?'<i></i> Durdur':'<i></i> Kaydet'
}
function finish(){
 clearInterval(clockID);clearInterval(countID);$('count').hidden=true
 stopPlay()
 if(rec&&rec.state!=='inactive'){$('record').disabled=true;rec.stop()}
 else{lock(false);show()}
}
async function record(){
 if(recording){finish();return}
 if(typeof MediaRecorder==='undefined')return notify('Bu tarayıcı kayıt desteklemiyor. Chrome veya Edge kullan.')
 if(!await camera())return
 stopPlay();silence();lock(true);startTime=0;rec=null
 let delay=settings.delay
 function begin(){
  clearInterval(countID);$('count').hidden=true
  if(!recording)return
  try{
   let mime=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x))
   let chunks=[],id=Date.now(),title=doc.title
   const r=rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:3800000})
   r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   r.onerror=()=>{notify('Kayıt sırasında cihaz hatası oluştu.');finish()}
   r.onstop=async()=>{
    let seconds=(performance.now()-startTime)/1000
    clearInterval(clockID);stopPlay();lock(false);$('record').disabled=false;stopCamera();focusMode(false);show()
    if(!chunks.length)return notify('Video verisi alınamadı.')
    let type=chunks[0].type||r.mimeType||mime
    let clip={id,title,seconds,ext:type.includes('mp4')?'mp4':'webm',blob:new Blob(chunks,{type})}
    try{await storeVideo('put',clip)}catch{ram.set(id,clip)}
    review(clip)
   }
   r.start(1000);startTime=performance.now()
   clockID=setInterval(updateClock,300);jump(offset>=duration?0:idx);run()
  }catch{lock(false);notify('Video kaydı başlatılamadı. Chrome veya Edge ile dene.')}
 }
 if(!delay)return begin()
 $('count').hidden=false;$('count').textContent=delay
 countID=setInterval(()=>{if(--delay===0)begin();else $('count').textContent=delay},1000)
}
on('record',record)
window.addEventListener('beforeunload',e=>{if(recording){e.preventDefault();e.returnValue=true}})
window.addEventListener('pagehide',()=>{stopCamera();silence()})


function compare(text,heard){
 let norm=w=>w.toLocaleLowerCase(lang).replaceAll('’',"'")
 let a=text.match(tokenRE)||[],b=heard.match(tokenRE)||[]
 let d=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0))
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=norm(a[i-1])===norm(b[j-1])?d[i-1][j-1]+1:Math.max(d[i-1][j],d[i][j-1])
 let hits=new Set(),i=a.length,j=b.length
 while(i&&j){
  if(norm(a[i-1])===norm(b[j-1])){hits.add(--i);j--}
  else if(d[i-1][j]>d[i][j-1])i--;else j--
 }
 return '<h2>'+hits.size+' / '+a.length+' kelime eşleşti</h2><p>'+a.map((w,i)=>'<b class="'+(hits.has(i)?'hit':'miss')+'">'+esc(w)+'</b>').join(' ')+'</p><p>Duyulan metin · '+esc(heard)+'</p>'
}
on('practice',()=>{
 let SR=window.SpeechRecognition||window.webkitSpeechRecognition
 openBox('Sesli prova','<h2>'+esc(lines[idx])+'</h2><p>Tarayıcının duyduğu kelimeleri metinle karşılaştırır. Eşleşme, aksan veya telaffuz puanı vermez. Sesin, tarayıcının tanıma hizmetine gönderilebilir.</p><div id="result" role="status"></div>'+(SR?'<button id="try" class="primary">@mic@ Dinlemeyi başlat</button>':'<p>Bu tarayıcı ses tanımayı desteklemiyor. Chrome ile deneyebilirsin.</p>'))
 if(!SR)return
 on('try',()=>{
  let r=practiceSession=new SR()
  r.lang=lang==='en'?'en-GB':'de-DE'
  $('try').disabled=true;$('result').textContent='Dinleniyor…'
  r.onresult=e=>{if(practiceSession===r)$('result').innerHTML=compare(lines[idx],e.results[0][0].transcript)}
  r.onerror=e=>{if(practiceSession===r)$('result').textContent=e.error==='not-allowed'?'Mikrofon izni verilmedi.':'Konuşma algılanmadı veya ses hizmetine erişilemedi.'}
  r.onend=()=>{if(practiceSession===r){$('try').disabled=false;if($('result').textContent==='Dinleniyor…')$('result').textContent='Ses algılanmadı.'}}
  try{r.start()}catch{r.onerror({});r.onend()}
 })
})
document.addEventListener('keydown',e=>{
 if($('modal').open||$('info').open||e.ctrlKey||e.altKey||e.metaKey||!doc)return
 if(e.key==='Escape'&&!recording)focusMode(false)
 if(e.key.toLowerCase()==='f'&&!recording)$('expand').click()
 if(e.target.tagName==='INPUT')return
 if(e.code==='Space'&&!(e.target.matches('button:focus-visible')&&e.target.id!=='play')){e.preventDefault();run()}
 if(e.key==='ArrowRight')jump(idx+1)
 if(e.key==='ArrowLeft')jump(idx-1)
})
for(let i=0;i<47;i++){
 let a=i/46
 $('ribbons').insertAdjacentHTML('beforeend','<path stroke-width="1.15" opacity="'+(.16+.51*Math.pow(Math.cos(a*3.6),2))+'" d="M -10 '+(25+143*a)+' C 180 '+(50+235*a)+' 245 '+(265-155*a)+' 465 '+(157+20*a)+' S 715 '+(70+210*a)+' 946 '+(147-51*a)+' S 1120 '+(85+50*a)+' 1210 '+(21+145*a)+'"/>')
}
engine.then(m=>{
 mod=m;voice=new m.eSpeakNGWorker();loadDoc(settings.id)
}).catch(e=>{console.error(e);$('stats').textContent='Ses motoru yüklenemedi. Sayfayı yenile.'})

