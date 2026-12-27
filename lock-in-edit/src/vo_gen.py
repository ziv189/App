# Local, free voiceover. Qwen3-TTS VoiceDesign (Apache-2.0) on CPU.
import torch, time, sys, json, numpy as np, soundfile as sf
from qwen_tts import Qwen3TTSModel
P='/tmp/claude-0/s/186910648072/scratchpad/'
torch.set_num_threads(4)
t=time.time()
m=Qwen3TTSModel.from_pretrained(P+'tools/models/qwen3tts-vd',device_map='cpu',dtype=torch.float32,attn_implementation='sdpa')
print('loaded',round(time.time()-t,1),flush=True)
jobs=json.load(open(sys.argv[1]))
for j in jobs:
    torch.manual_seed(j.get('seed',0)); t=time.time()
    w,sr=m.generate_voice_design(text=j['text'],instruct=j['instruct'],language='English',max_new_tokens=j.get('max',360),temperature=j.get('temp',0.9))
    sf.write(P+'audio/vo/'+j['name']+'.wav',w[0],sr); print(j['name'],sr,round(len(w[0])/sr,2),'s audio in',round(time.time()-t,1),flush=True)
