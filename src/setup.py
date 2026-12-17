"""Get pinned, integrity-checked build dependencies. Requires Python 3.12+."""
import io,tarfile,json,hashlib,urllib.request
from pathlib import Path
for name,(url,digest) in json.loads(Path('packages.json').read_text('utf8')).items():
 print(name)
 data=urllib.request.urlopen(url,timeout=60).read()
 if hashlib.sha512(data).hexdigest()!=digest:
  raise ValueError('SHA512 mismatch: '+name)
 with tarfile.open(fileobj=io.BytesIO(data),mode='r:gz') as ar:
  for entry in ar:
   if entry.name.startswith('package/') and entry.isfile():
    entry.name=entry.name.removeprefix('package/')
    ar.extract(entry,Path('vendor')/name,filter='data')

