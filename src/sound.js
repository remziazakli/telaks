
const engine=Module({getPreloadedPackage:()=>bytes.buffer})
let mod,voice,lang,ctx,src,spoken,voiceToken=0
function selectVoice(l){
 if(voice.set_voice(l==='en'?'gmw/en-GB-x-rp':'gmw/de','',0,0,'')!==0)throw Error('Ses verisi bulunamadı')
 lang=l
}
const decoder=new TextDecoder()
function ipa(word){
 const p=voice.convert_to_phonemes(word,true).ptr
 if(!p)return ''
 const result=decoder.decode(mod.HEAPU8.subarray(p,mod.HEAPU8.indexOf(0,p)))
 mod._free(p)
 return result.replace(/\([a-z-]+\)/g,'').replaceAll('|','').trim()
}
const soundsMap={'ɛː':'ee','ʊɐ':'ur','aɪə':'ayı','aʊə':'auı','ɪɐ':'ir','ɛɐ':'er','ɔɐ':'or','ʏɐ':'ür','œɐ':'ör','ʊɹ':'ur','ɪɹ':'ir','eɪə':'eyı','ɑɐ':'ar','əʊə':'ouı','ɡ':'g','θ':'t','ð':'d','ʃ':'ş','ʒ':'j','dʒ':'c','tʃ':'ç','ɹ':'r','ɾ':'r','ʁ':'r','j':'y','w':'v','ŋ':'ng','x':'h','ç':'h','ʔ':'','ɫ':'l','ɐ':'a','ɜ':'a','ɜː':'öö','ɪ':'i','ʊ':'u','ɛ':'e','æ':'e','ɑ':'a','ɑː':'aa','ɒ':'o','ɔ':'o','ɔː':'oo','uː':'uu','iː':'ii','yː':'üü','ʏ':'ü','øː':'öö','œ':'ö','oː':'oo','eː':'ee','ʌ':'a','əʊ':'ou','aʊ':'au','aɪ':'ay','eɪ':'ey','ɔɪ':'oy','ɔø':'oy','iə':'iı','ɪə':'iı','eə':'eı','ɛə':'eı','ʊə':'uı','uə':'uı','əl':'ıl','ən':'ın','əm':'ım','ɚ':'ı','ɐ̯':'a','ɐː':'aa','ɪ̈':'i','ɨ':'ı','ɝ':'ö','ɣ':'ğ','β':'v','ʍ':'v','ʲ':'y','ʔ':'','ɬ':'l','ɲ':'ny','ʀ':'r','œː':'öö','ɔy':'oy','əɹ':'ır'}
function renderSound(raw){
 let result='',stress=-1,len=1,nuclei=0
 for(const chunk of raw.split(/\s+/)){
  if(result)result+=' '
  for(let token of chunk.split('_')){
   let hit=token.includes('ˈ')
   token=token.replace(/[ˈˌ​]/gu,'')
   if(!token)continue
   let tr=token==='ɐ'&&lang==='en'?'ı':token==='a'&&lang==='en'?'e':token==='ə'?(lang==='en'?'ı':'e'):token==='y'?'ü':soundsMap[token]??Array.from(token.replace(/[ː̩̯]/gu,'')).map(c=>soundsMap[c]??c).join('')
   
   if(hit){stress=result.length;len=tr.length}
   if(/[aeıioöuü]/.test(tr))nuclei++
   result+=tr
  }
 }
 const tidy=v=>v.replace(/ng([gk])/g,'n$1').replace(/tş/g,'ç')
 return {tr:tidy(result).trim(),stress:nuclei>1&&stress>=0?tidy(result.slice(0,stress)).length:-1,len,raw,ipa:raw.replaceAll('_','')}
}
const memo=new Map()
function sound(word){
 let key=lang+'|'+word
 if(memo.has(key))return memo.get(key)
 let phon=word.length<=48?ipa(word.replaceAll('’',"'")):''
 let out=renderSound(phon)
 if(!out.tr)out.tr=word
 if(memo.size>4500)memo.clear()
 memo.set(key,out);return out
}
const tokenRE=/\p{L}[\p{L}\p{M}]*(?:['’]\p{L}+)*|\d+(?:[.,]\d+)*/gu
function analyse(line){
 let tokens=Array.from(line.matchAll(tokenRE)),parts=[]
 let full=line.length<300?ipa(line.replace(/[^\p{L}\p{N} '’]/gu,' ').replaceAll('’',"'")).split(/\s+/):[]
 let fit=full.length===tokens.length
 for(let i=0;i<tokens.length;i++){
  let m=tokens[i],w=m[0],end=m.index+w.length,next=tokens[i+1]
  let a=fit&&full[i].replace(/_/g,'')?renderSound(full[i]):sound(w)
  if(!a.tr||w.length>48)a=sound(w)
  if(lang==='en'&&w==='a'&&tokens.length>1)a={tr:'ı',raw:'ə',ipa:'ə',stress:-1,len:1}
  let rest=line.slice(end,next?.index??line.length)
  parts.push({...a,w,before:i?'':line.slice(0,m.index),after:rest.trimEnd(),key:w.toLowerCase(),pause:/[,;:–—]/.test(rest)?1:0})
 }
 const starts=lang==='en'?'in on with for from to at of by as an a the my your our and i we you it is can have would':'im in am an mit auf zum zur für von aus der die das ein eine ich wir sie du es und'
 const pairs=lang==='en'?'good morning|good afternoon|good evening|thank you|nice to|want to|going to|look forward|would like|each other|last year|new york|how are|of course|a little':'guten morgen|guten tag|guten abend|vielen dank|wie geht|sehr gut|freut mich|auf wiedersehen'
 let since=0
 for(let i=0;i<parts.length;i++){
  const a=parts[i],b=parts[i+1]
  if(b&&!a.pause&&!a.linkEnd&&a.w.length+b.w.length<15&&(pairs.split('|').includes(a.key+' '+b.key)||starts.split(' ').includes(a.key)&&!['for','and','und'].includes(a.key)&&!pairs.split('|').some(x=>x.startsWith(b.key+' ')))){
   a.link=true;b.linkEnd=true
  }
  since++
  if(since>=7&&!a.link&&parts.length-i>3&&b&&!b.linkEnd)a.pause=1
  if(a.pause)since=0
  if(!b)a.pause=2
 }
 return parts
}
function splitText(text){
 let lines=[]
 for(let par of text.split(/\r?\n/)){
  let chunks=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(lang,{granularity:'sentence'}).segment(par)].map(s=>s.segment):[par]
  for(let s of chunks){
   let line=''
   for(let w of s.trim().split(/\s+/)){
    if(line&&((line+' '+w).length>105||line.split(' ').length>=16||line.length>=52&&/[,;:]$/.test(line))){lines.push(line);line=''}
    line+=(line?' ':'')+w
   }
   if(line)lines.push(line)
  }
 }
 return lines.filter(x=>x.match(tokenRE))
}
function silence(){
 voiceToken++
 if(src){src.onended=null;src.stop();src=null}
 if(spoken){speechSynthesis.cancel();spoken=null}
 $('listen').innerHTML='@volume-2@ Dinle'
 $('listen').classList.remove('on')
}
async function hear(text,rate=settings.speed){
 if(recording)return
 let was=src||spoken
 silence();stopPlay()
 if(was&&text===lines[idx])return
 let seq=voiceToken
 $('listen').innerHTML='@square@ Durdur'
 $('listen').classList.add('on')
 function done(){if(seq===voiceToken)silence()}
 async function offline(){
  if(seq!==voiceToken)return
  try{
   ctx??=new AudioContext()
   await ctx.resume()
   if(seq!==voiceToken)return
   let chunks=[],size=0
   voice.set_rate(Math.round(144*rate))
   voice.synthesize(text.replace(/[\[\]<>]/g,''),(samples)=>{chunks.push(samples);size+=samples.length;return false})
   if(!size)throw Error()
   let buffer=ctx.createBuffer(1,size,voice.get_samplerate()),p=0
   const channel=buffer.getChannelData(0);for(let c of chunks)for(let v of c)channel[p++]=v/32768
   src=ctx.createBufferSource();src.buffer=buffer;src.connect(ctx.destination);src.onended=done;src.start()
  }catch{done();notify('Ses çalınamadı. Tarayıcının ses iznini kontrol et.')}
 }
 const locale=lang==='en'?'en-GB':'de-DE'
 let local=window.speechSynthesis?.getVoices().find(v=>v.localService&&v.lang.replace('_','-').toLowerCase()===locale.toLowerCase())
 if(local){
  let u=spoken=new SpeechSynthesisUtterance(text)
  u.voice=local;u.lang=locale;u.rate=rate*.9;u.onend=done;u.onerror=offline
  speechSynthesis.speak(u)
 }else await offline()
}
window.speechSynthesis?.getVoices()

