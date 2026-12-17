const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const url=process.argv[2]||require('url').pathToFileURL(process.cwd()+'/public/index.html').href
const download=process.argv.includes('--download')
;(async()=>{
 const b=await chromium.launch({channel:process.env.EDGE?'msedge':'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+require('path').resolve('test/en0.wav')]})
 try{
 const p=await b.newPage({viewport:{width:1240,height:910}})
 const errors=[]
 p.on('pageerror',e=>{console.log('ERROR',e.message.slice(0,180));errors.push(e.message)})
 p.on('console',m=>{if(m.type()!=='info')console.log('browser',m.text().slice(0,190))})
 p.on('request',r=>{if(r.method()!=='GET')errors.push(r.method())})
 if(url.startsWith('file:')&&!download)await p.context().setOffline(true)
 p.setDefaultTimeout(10000)
 const click=s=>p.click('#'+s),wait=(s,timeout=10000)=>p.waitForFunction(s,null,{timeout}),ev=s=>p.evaluate(s)
 await p.goto(url);await click('practice');await p.waitForSelector('#install')
 await p.screenshot({path:'test/ai-start.png'})
 if(!download){
  await p.setInputFiles('#modelFile',{name:'bad.onnx',mimeType:'application/octet-stream',buffer:Buffer.from('invalid')})
  await p.waitForSelector('.aiError');await p.setInputFiles('#modelFile','vendor/model.onnx')
 }else await click('install')
 await wait('aiEngine.ready||!!document.querySelector(".aiError")',240000)
 assert(await ev('aiEngine.ready'),await p.innerText('#aiActions'))
 log('ready')
 assert(await ev('(()=>{try{normalise(new Float32Array(32000));return false}catch{return true}})()'))
 assert(!await ev('document.querySelector("#modal").innerText.includes("@")'))
 async function record(name){
  await p.setInputFiles('#audioIn','test/'+name+'.wav')
  await wait('!!document.querySelector(".gauge")||!!document.querySelector(".aiError")',50000)
  const a=await ev('trial.out && [trial.out.score,trial.out.items.map(x=>x.w+"="+x.score+(x.flag?"!":"")).join(", ")]')
  if(!a)throw Error(await p.innerText('#aiActions'))
  log(name,...a)
  return a
 }
 if(!download){
  await click('aiMic');await p.waitForSelector('#grade')
  await p.waitForTimeout(3600);await click('grade');await wait('!!document.querySelector(".gauge")||!!document.querySelector(".aiError")',40000)
  log('mic',await p.innerText('#aiReport').then(s=>s.slice(0,95)),await p.innerText('#aiActions'))
  assert(await ev('!trial.stream&&!trial.recording && !!trial.out'))
 }
 let [good]=await record('en0')
 let [bad,report]=await record('en1')
 await p.screenshot({path:'test/ai-result.png'})
 await p.setViewportSize({width:390,height:844})
 await p.screenshot({path:'test/ai-mobile.png'})
 log('overflow',await ev('$("modal").scrollWidth-$("modal").clientWidth'))
 assert(good>bad&&/morning=\d+!/.test(report))
 await p.click('[data-chip="1"]')
 await p.click('[data-slow="1"]');await wait('!!src||!!spoken')
 await p.click('[data-drill="1"]');assert(await ev('trial.text==="morning"'))
 if(!download){
  await p.evaluate(()=>{let w=estimate(analyse("book"),[{p:"b",c:1},{p:"ʊ",c:1},{p:"k",c:1}],"en");if(w.score!==100)throw Error("aligned word")})
 }
 await click('backLine');assert(await ev('trial.out.score==='+bad))
 if(!download){
  assert((await record('en2'))[1].includes('me=0!'));assert(/thank=\d+!/.test((await record('en3'))[1]))
 }
 await click('close')
 await click('de');await click('practice');await p.waitForSelector('#aiMic')
 let [dg]=await record('de0'),[db,dreport]=await record('de1')
 assert(dg>db&&/Morgen=\d+!/.test(dreport))
 if(!download)assert((await record('de2'))[1].includes('die=0!'))
 await click('close')
 await p.reload();await click('practice');await p.waitForSelector('#aiMic',{timeout:20000})
 log('PASS cached reload',await ev('aiEngine.ready'))
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,690));process.exitCode=1})
function log(...args){console.log(...args)}

