"""Tekee kuulutusten äänipalat kansioon public/aani/. Ajetaan vain, kun sanat (src/announce-words.js) muuttuvat.
Tarvitsee: pip install sherpa-onnx==1.12.39 numpy, ffmpeg ja puretun mallin
https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-fi_FI-harri-medium.tar.bz2
Käyttö: python scripts/kuulutus/build.py <mallin kansio>
"""
import json, os, subprocess, sys
import numpy as np
import sherpa_onnx

model = sys.argv[1]
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
words = json.loads(subprocess.check_output(['node', '-e', "import('./src/announce-words.js').then(m => console.log(JSON.stringify(m.clips())))"], cwd=root))
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(num_threads=4, vits=sherpa_onnx.OfflineTtsVitsModelConfig(
    model=f'{model}/fi_FI-harri-medium.onnx', tokens=f'{model}/tokens.txt', data_dir=f'{model}/espeak-ng-data', noise_scale=0.4, noise_scale_w=0.5))))
out = os.path.join(root, 'public', 'aani')
os.makedirs(out, exist_ok=True)
for key, w in words.items():
    a = tts.generate(w[-1], speed=0.93)
    x, rate = np.array(a.samples, dtype=np.float32), a.sample_rate
    loud = np.flatnonzero(np.abs(x) > 0.015)
    x = x[max(0, loud[0] - rate // 50):loud[-1] + rate // 16]  # hiljaisuus pois alusta ja lopusta
    x *= min(0.11 / np.sqrt(np.mean(x ** 2)), 0.95 / np.abs(x).max())  # kaikki palat yhtä kovia
    fade = rate // 200
    x[:fade] *= np.linspace(0, 1, fade)
    x[-fade:] *= np.linspace(1, 0, fade)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-', '-b:a', '32k', f'{out}/{key}.mp3'], input=x.tobytes(), check=True)
for f in os.listdir(out):
    if f[:-4] not in words:
        os.remove(os.path.join(out, f))
print(len(words), 'palaa')
