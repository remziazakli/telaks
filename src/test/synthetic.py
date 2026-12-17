import sys,wave
sys.path.insert(0,'test/deps')
from piper_tts import PiperVoice
for lang,name,ls in [
 ('en','en_GB-alba-medium',['Good morning, thank you for having me today.','Good evening, thank you for having me today.','Good morning, thank you for having today.','Good morning, tank you for having me today.','I wrote the code in C.','I wrote the road in C.','I like reading books in the park.','I like reading books in the dark.','book','back','The weather is beautiful today.','He likes to drink a glass of water.','Hello world.','Thank you very much.']),
 ('de','de_DE-thorsten-medium',['Guten Morgen, vielen Dank für die Einladung.','Guten Abend, vielen Dank für die Einladung.','Guten Morgen, vielen Dank für Einladung.','Ich lerne Deutsch.','Ich lerne Englisch.','Ich freue mich, heute hier zu sein.','Schule','Schuhe','Das ist mein Haus.','Das ist mein Auto.'])]:
 voice=PiperVoice.load('test/'+name+'.onnx')
 for i,s in enumerate(ls):
  with wave.open(f'test/{lang}{i}.wav','wb') as f:voice.synthesize_wav(s,f)

