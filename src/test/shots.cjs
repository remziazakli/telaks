const {chromium}=require('playwright')
;(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'})
 try{
 const p=await b.newPage()
 p.on('pageerror',e=>console.log('error',e.message.slice(0,180)))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,170))})
 await p.goto(require('url').pathToFileURL(process.cwd()+'/public/index.html').href)
 await p.waitForSelector('.piece',{timeout:3000})
 for(let [width,height] of [[1366,850],[390,844],[320,630],[768,930]]){
 await p.setViewportSize({width,height});await p.evaluate(()=>document.fonts.ready)
 console.log(width,await p.evaluate(()=>[document.documentElement.scrollWidth,document.querySelector('#words').innerText,document.querySelector('#sounds').innerText]))
 await p.screenshot({path:'test/'+width+'.png'})
 }
 }finally{await b.close()}
})().catch(e=>console.log(e.message.slice(0,550)))
