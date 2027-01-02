"""Tekee kuulutusten äänipalat kansioon public/aani/. Ajetaan vain, kun sanat (src/announce-words.js) muuttuvat.
Ääni on Supertonic 3 -koneäänen tyyli F5 (malli BigScience Open RAIL-M -lisenssillä, ei mukana repossa).
Tarvitsee: pip install supertonic==1.3.1 numpy, ffmpeg ja mallin
https://huggingface.co/Supertone/supertonic-3 (revisio 3cadd1e: onnx/, voice_styles/, config.json)
Käyttö: python scripts/kuulutus/build.py <mallin kansio> [avain ...]
"""
import json, os, subprocess, sys
import numpy as np
import supertonic

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
words = json.loads(subprocess.check_output(['node', '-e', "import('./src/announce-words.js').then(m => console.log(JSON.stringify(m.clips())))"], cwd=root))
tts = supertonic.TTS(model_dir=sys.argv[1], auto_download=False)
voice = tts.get_voice_style('F5')
out = os.path.join(root, 'public', 'aani')
os.makedirs(out, exist_ok=True)
RATE = 44100
# pehmennys: vähän lämpöä, terävät ylä-äänet pois
SOFT = 'equalizer=f=250:t=q:w=0.8:g=2,highshelf=f=3500:g=-5,lowpass=f=9000'
for key in sys.argv[2:] or words:
    np.random.seed(1)
    x = tts.synthesize(words[key][-1], voice, total_steps=12, speed=0.84, lang='fi')[0].reshape(-1).astype(np.float32)
    loud = np.flatnonzero(np.abs(x) > 0.012)
    x = x[max(loud[0] - 200, 0):loud[-1] + 800]  # hiljaisuus pois alusta ja lopusta
    x *= min(0.11 / np.sqrt(np.mean(x ** 2)), 0.95 / np.abs(x).max())  # kaikki palat yhtä kovia
    fade = RATE // 100
    x[:fade] *= np.linspace(0, 1, fade)
    x[-fade:] *= np.linspace(1, 0, fade)
    x = np.concatenate([x, np.zeros(int(0.14 * RATE), np.float32)])  # rauhallinen rytmi
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af', SOFT, '-ar', '32000', '-b:a', '40k', f'{out}/{key}.mp3'], input=x.tobytes(), check=True)
if not sys.argv[2:]:
    for f in os.listdir(out):
        if f[:-4] not in words:
            os.remove(os.path.join(out, f))
print(len(sys.argv[2:] or words), 'palaa')
