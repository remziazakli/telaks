from pathlib import Path
import re,base64,html,json,shutil
b64=lambda x:base64.b64encode(x).decode()
read=lambda x:Path(x).read_text('utf8')
dest=Path('public')
dest.mkdir(exist_ok=True)
js=read('vendor/engine/espeak-ng.js')
binary=Path('vendor/engine/espeak-ng.data').read_bytes()
files=[]
data=bytearray()
for name,start,end in re.findall(r'filename:"([^"]+)",start:(\d+),end:(\d+)',js):
 if name.split('espeak-ng-data/')[-1] in 'lang/gmw/en lang/gmw/en-GB-x-rp lang/gmw/de en_dict de_dict intonations phondata phonindex phontab'.split():
  old=len(data)
  data+=binary[int(start):int(end)]
  files.append(dict(filename=name,start=old,end=len(data)))
assert len(files)==9
js=re.sub(r'loadPackage\(\{files:\[.*?\],remote_package_size:\d+\}\)',lambda m:'loadPackage('+json.dumps(dict(files=files,remote_package_size=len(data)))+')',js).replace('export default Module;','')
js=js.replace('import.meta.url','location.href')
js+='\nconst bytes=Uint8Array.from(atob("'+b64(data)+'"),x=>x.charCodeAt(0));\n'
fonts=''
for lang,ur in [('latin-ext','U+0100-02AF,U+1E00-1EFF'),('latin','U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2190-2199')]:
 font=b64(Path(f'vendor/manrope/files/manrope-{lang}-wght-normal.woff2').read_bytes())
 fonts+='@font-face{font-family:Manrope;font-weight:200 800;font-display:swap;src:url(data:font/woff2;base64,'+font+') format("woff2");unicode-range:'+ur+'}'
licenses=''
for folder,title in [('engine','eSpeak NG · Echogarden Emscripten · GPL-3.0'),('icons','Lucide'),('fflate','fflate'),('manrope','Manrope')]:
 v=json.loads(read('vendor/'+folder+'/package.json'))['version']
 licenses+='<details><summary>'+title+' '+v+'</summary><pre>'+html.escape(read('vendor/'+folder+('/COPYING' if folder=='engine' else '/LICENSE')))+'</pre></details>'
import gzip
from html import escape
licenses+='<details><summary>ONNX Runtime Web · MIT</summary><pre>'+escape(read('ort-LICENSE'))+'</pre></details>'
app=read('app.js')+read('coach.js')+read('ai.js')
vocab=json.loads(read('vocab.json'))
worker=read('ai-worker.js').replace('~vocab~',json.dumps(sorted(vocab,key=vocab.get),ensure_ascii=False))
runtime=read('vendor/ort/dist/ort.wasm.bundle.min.mjs')
runtime=runtime.split('export{')[0].replace('import.meta.url','self.location.href')
worker="const ortLib=(()=>{"+runtime+";return {InferenceSession:gs,Tensor:pe,env:Y}})();\n"+worker
wasm=b64(gzip.compress(Path('vendor/ort/dist/ort-wasm-simd-threaded.wasm').read_bytes(),compresslevel=3,mtime=0))
payload=''.join('<script id="'+name+'" type="application/octet-stream">'+data+'</script>' for name,data in [('aiCore',b64(worker.encode())),('aiWasm',wasm)])
page=read('page.html')
icons=''
for icon in sorted(set(re.findall(r'@([a-z][-a-z0-9]*)@',page+app+read('sound.js')))):
 p=read('vendor/icons/icons/'+icon+'.svg')
 icons+='<symbol viewBox="0 0 24 24" id="i-'+icon+'">'+p.split('stroke-linejoin=')[1].split('>',1)[1].split('</svg>')[0]+'</symbol>'
def markup(s):
 return re.sub(r'@([a-z][-a-z0-9]*)@',r'<svg class="ic" aria-hidden="true"><use href="#i-\1"/></svg>',s)
code=read('vendor/fflate/umd/index.js')+'\n;\n'+js+markup(read('sound.js'))+markup(app)
assert '</script' not in code.lower()
out=markup(page).replace('~icons~',icons).replace('~style~',fonts+read('style.css')+read('ai.css')).replace('~licenses~',licenses).replace('~code~',code).replace('~ai~',payload)
(dest/'index.html').write_bytes(out.encode())
print(len(out),'characters')

