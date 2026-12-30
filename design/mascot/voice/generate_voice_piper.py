"""Fill missing Chiron voice clips with the local neural Piper voice (ru_RU-ruslan-medium)
and apply the same brutal-baritone ffmpeg chain (pitch down, bass, compressor, limiter).

Requires: piper-tts installed (pip) in PYTHONPATH, ffmpeg on PATH, voice model files.
Env: PIPER_DIR — dir with ru_RU-ruslan-medium.onnx(.json), default %TEMP%\\kalos-piper
"""
import json
import os
import subprocess
import sys
import tempfile
import wave

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
LINES_JSON = os.path.join(HERE, 'lines.json')
OUT_DIR = os.path.join(ROOT, 'assets', 'mascot', 'voice')
MODEL_DIR = os.environ.get('PIPER_DIR', os.path.join(tempfile.gettempdir(), 'kalos-piper'))
MODEL = os.path.join(MODEL_DIR, 'ru_RU-ruslan-medium.onnx')
CONFIG = MODEL + '.json'

# Piper outputs 22050 Hz; lower pitch by 0.93, tempo-compensate, then bass/compressor/limiter.
FF = (
    'aresample=24000,asetrate=24000*0.93,aresample=24000,atempo=1/0.93,'
    'bass=g=4:f=110:w=0.6,equalizer=f=240:t=q:w=1.2:g=2,'
    'acompressor=threshold=-14dB:ratio=3:attack=8:release=160:makeup=2,'
    'alimiter=limit=0.93'
)


def main():
    from piper import PiperVoice  # noqa: WPS433

    lines = json.load(open(LINES_JSON, encoding='utf-8'))
    missing = [e for e in lines if not (os.path.exists(os.path.join(OUT_DIR, e['id'] + '.mp3'))
                                        and os.path.getsize(os.path.join(OUT_DIR, e['id'] + '.mp3')) > 2000)]
    print('missing clips:', len(missing))
    if not missing:
        return
    voice = PiperVoice.load(MODEL, config_path=CONFIG if os.path.exists(CONFIG) else None)
    made = 0
    for e in missing:
        text = e['text']
        wav_tmp = os.path.join(tempfile.gettempdir(), 'chiron_piper_' + e['id'] + '.wav')
        mp3 = os.path.join(OUT_DIR, e['id'] + '.mp3')
        try:
            with wave.open(wav_tmp, 'wb') as wf:
                voice.synthesize_wav(text, wf)
            proc = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav_tmp, '-af', FF,
                                   '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', mp3],
                                  capture_output=True, text=True)
            if proc.returncode != 0:
                print('ffmpeg fail', e['id'], proc.stderr[:160])
                continue
            made += 1
            print('ok', e['id'], os.path.getsize(mp3) // 1024, 'KB', text[:48])
        finally:
            try:
                os.remove(wav_tmp)
            except OSError:
                pass
    print('made:', made)


if __name__ == '__main__':
    main()
