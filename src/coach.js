
// Weighted phone alignment against the current RP / German target.
// Scores are practice estimates, not probabilities of native speech.
function phoneList(raw){
 return raw.replace(/[ˈˌ​]/gu,'').split(/[_\s]+/).filter(Boolean).flatMap(p=>({'əl':['ə','l'],'ən':['ə','n'],'əm':['ə','m'],'əɹ':['ə','ɹ'],'ɫ':['l'],'g':['ɡ'],'tʃ':['t','ʃ'],'dʒ':['d','ʒ'],'ts':['t','s'],'pf':['p','f'],'ɐ̯':['ɐ']}[p]||[p]))
}
function phoneGap(a,b,l,word){
 if(a===b)return 0
 const group=s=>s.split(' ').includes(a)&&s.split(' ').includes(b)
 if(group('ɹ ɾ r ʁ ʀ')||group('ɒ ɔ')||group('ə ɐ ɚ')||group('əʊ oʊ')||group('aɪ ai')||group('ɔø ɔɪ ɔy')||group('ɡ g'))return .06
 if(l==='en'){
  if(group('a æ')||group('ɐ ʌ')||group('ɔː oː')||group('ɜː ɚ ɝ')||group('a ɑː')||group('i iː'))return .1
  if(group('oː əʊ oʊ')||group('e ɛ')||group('æ ɛ')||group('ʌ ə')||group('ɪ ə')||group('ð θ'))return .32
  if(/^(for|of|to|and|in|can|from|a|the|at|or|was|an|are|is|as|your|our|you)$/.test(word)&&group('ɐ ə ɚ ɹ ɔː ɒ æ ʌ ɪ ɑː iː uː ɛ'))return .23
 }else if(group('ɜ ɐ ə')||group('ɛ e')||group('yː y')||group('ɔø aʊ')||group('ɑː aː')||group('ʁ ɐ'))return .22
 if(a.replace('ː','')===b.replace('ː',''))return .34
 if(['d t','b p','ɡ k','s z','f v','ʃ ʒ','ŋ n','x ç h','i ɪ iː','u ʊ uː','ɔ ɑ ɒ','e ɛ eː','y ʏ ü','o ɔ oː'].some(group))return .56
 return 1
}
function estimate(target,phones,l){
 const items=target.map(p=>({...p,ops:[],expected:phoneList(p.raw||p.ipa||'')}))
 const want=items.flatMap((w,i)=>w.expected.map(p=>({p,i})))
 const got=phones.flatMap(x=>phoneList(x.p).map(p=>({...x,p})))
 let n=want.length,m=got.length
 if(!n||!m||m>650||n>500||!got.some(x=>x.c>.2))return null
 const d=Array.from({length:n+1},()=>new Float64Array(m+1))
 const path=Array.from({length:n+1},()=>new Uint8Array(m+1))
 const del=i=>want[i].p==='ə'&&items[want[i].i].expected.length>2?.42:1
 const add=j=>j&&got[j].p===got[j-1].p?.28:(got[j].p==='ʔ'?.26:.92)
 for(let i=1;i<=n;i++){d[i][0]=d[i-1][0]+del(i-1);path[i][0]=1}
 for(let j=1;j<=m;j++){d[0][j]=d[0][j-1]+add(j-1);path[0][j]=2}
 for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){
  const a=want[i-1],b=got[j-1]
  const match=d[i-1][j-1]+phoneGap(a.p,b.p,l,items[a.i].key)
  const skip=d[i-1][j]+del(i-1),extra=d[i][j-1]+add(j-1)
  const cost=d[i][j]=Math.min(match,skip,extra)
  path[i][j]=cost===match?0:cost===skip?1:2
 }
 let i=n,j=m
 while(i||j){
  const op=path[i][j],x=i-(op!==2),y=j-(op!==1)
  const a=op===2?null:want[x],b=op===1?null:got[y]
  let wi=a?.i??want[Math.max(0,i-1)].i
  items[wi].ops.unshift({to:a?.p,heard:b?.p,c:b?.c??1,t:b?.t,cost:d[i][j]-d[x][y]})
  i=x;j=y
 }
 let total=0
 for(let w of items){
  const aligned=w.ops.filter(o=>o.heard&&o.to)
  w.missing=!aligned.length
  const penalty=w.ops.reduce((sum,o)=>sum+o.cost*(o.c<.28?.68:1),0)
  w.score=w.missing?0:Math.max(0,Math.round(100*(1-penalty/Math.max(1,w.expected.length))))
  w.issue=w.ops.slice().sort((a,b)=>b.cost-a.cost)[0]
  w.flag=w.missing||w.score<83||(w.issue?.cost>=.91&&w.issue?.c>=.48)
  w.weak=!w.missing&&aligned.every(o=>o.c<.32)
  w.heard=w.ops.map(o=>o.heard||'').join('')
  total+=w.score
 }
 return {score:Math.round(total/items.length),items}
}
const cues={
 'm':'Dudaklarını birleştir ve sesi burnundan geçirerek başlat.',
 'n':'Dil ucunu üst dişlerinin hemen arkasına yerleştir, havayı burundan ver.',
 'l':'Dil ucunu üst dişlerinin arkasına değdir. Havayı dilinin yanlarından geçir.',
 'p':'Dudaklarını kapat. Biriken havayı tek seferde bırak.',
 'b':'Dudaklarını kapat, sesini titreştirerek aç.',
 'k':'Dilinin arkasını damağa yaklaştırıp havayı kısa bir hareketle bırak.',
 'ɡ':'Dilinin arkasını yumuşak damağa değdirip sesini titreştirerek bırak.',
 't':'Dil ucunu üst dişlerin hemen arkasına getir ve havayı kısa bir hareketle bırak.',
 'd':'Dil ucunu üst dişlerin arkasına değdir, sesini titreştirerek bırak.',
 'f':'Üst dişlerini alt dudağına hafifçe değdir ve hava üfle.',
 'j':'Türkçedeki y sesiyle bir sonraki ünlüye hızla geç.',
 'ɛ':'Çeneni hafifçe aç ve kısa bir e sesi çıkar.',
 'ɔ':'Dudaklarını yuvarla ve kısa, açık bir o söyle.',
 'ʌ':'Dudaklarını gevşet ve kısa, açık bir a sesi çıkar.',
 'aʊ':'A ile başla ve aynı hecede u sesine doğru kay.',
 'θ':'Dil ucunu dişlerinin arasına hafifçe getir. Ses tellerini titreştirmeden hava üfle.',
 'ð':'Dil ucunu dişlerinin arasına hafifçe getir ve boğazında titreşim hissederek ses ver.',
 'w':'Dudaklarını yuvarla, ardından hemen sonraki sese geç. Dişlerin alt dudağına değmesin.',
 'v':'Üst dişlerini alt dudağına hafifçe değdir, sesini titreştir.',
 'ɹ':'Dil ucunu hafifçe geriye çek. Damağına dokundurmadan sesi çıkar.',
 'ŋ':'Dilin arkasını yukarı kaldır ve havayı burnundan ver. Sonuna ayrı bir g ekleme.',
 'ɪ':'Kısa, gevşek bir i sesi çıkar. Uzatma.',
 'iː':'Ağzının iki yanını hafifçe ger ve i sesini uzat.',
 'ʊ':'Dudaklarını hafifçe yuvarla ve kısa, gevşek bir u söyle.',
 'uː':'Dudaklarını yuvarlayıp u sesini uzat.',
 'æ':'Ağzını e derken olduğundan biraz daha fazla aç. A ile e arasında bir ses çıkar.',
 'ɑː':'Çeneni gevşet ve ağzını açarak uzun bir a söyle.',
 'ə':'Bu heceyi kısa ve vurgusuz bırak. Ağzını gevşet.',
 'ɐ':'Dilini gevşek tut ve kısa, açık bir ses çıkar.',
 'ɔː':'Dudaklarını yuvarlayıp açık bir o sesini uzat.',
 'ɜː':'Dudaklarını yuvarlamadan, dilini ortada tutarak sesi uzat.',
 'aɪ':'A sesinden i sesine tek hecede kay.',
 'eɪ':'E sesinden i sesine tek hecede kay.',
 'əʊ':'Ağzını gevşek aç, sonra dudaklarını u sesine doğru yuvarla.',
 'ɔø':'O ile başla, dudaklarını ö yönüne getirerek tek hecede oy söyle.',
 'ç':'Dilin ortasını sert damağa yaklaştır. İnce bir sürtünme sesi çıkar.',
 'x':'Dilin arkasını yumuşak damağa yaklaştır ve havayı dar aralıktan geçir.',
 'ʃ':'Dudaklarını hafifçe öne çıkararak ş sesi ver.',
 'ʁ':'Dilin arkasını hafifçe yükselt. R sesini boğaza yakın çıkar.',
 'yː':'İ söylerken dudaklarını ü biçiminde yuvarla ve sesi uzat.',
 'øː':'Dudaklarını yuvarla ve ö sesini uzat.',
 's':'Dişlerini birbirine yaklaştır. Dilinin ortasından hava geçirerek s sesi çıkar.',
 'z':'S derken boğazında titreşim oluştur.',
 'h':'Boğazını sıkmadan hafifçe nefes ver.'
}
function explain(w){
 if(w.missing)return 'Bu kelime duyulmadı. Örneği dinle ve kelimeyi cümledeki yerine ekleyerek tekrar oku.'
 if(w.weak)return 'Ses net seçilemedi. Kelimeyi mikrofona biraz daha yakın söyle.'
 const a=w.issue
 if(!w.flag)return 'Hedef sese yakın. Örneği dinleyerek ritmini kontrol edebilirsin.'
 if(!a?.to)return 'Fazladan bir ses algılandı. Kelimeyi yavaş dinle, ardından tek seferde söyle.'
 const soundHint=cues[a.to]||(lang==='en'&&a.to==='a'?cues['æ']:'Yavaş örneği dinle ve bu sesi kelimenin içinde tekrar et.')
 const problem=a.heard?'Algılanan ses /'+a.heard+'/. Hedef /'+a.to+'/. ':'/'+a.to+'/ sesi eksik duyuldu. '
 return problem+soundHint
}

