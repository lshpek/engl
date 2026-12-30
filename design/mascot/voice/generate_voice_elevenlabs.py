"""Generate Chiron's voice clips with ElevenLabs (multilingual v2, deep male voice).

Requires an ElevenLabs API key (env ELEVENLABS_API_KEY or --key). If the key is absent the script
explains what to do and exits with code 2 without touching existing clips.

Usage:
  set ELEVENLABS_API_KEY=sk_...
  python generate_voice_elevenlabs.py [--voice nPczCjzI2devNBz1zQrb] [--model eleven_multilingual_v2]
                                      [--lines lines.json] [--out ../../../assets/mascot/voice]
                                      [--only chiron_001,chiron_002]

After generation run:  node build_manifest.cjs
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
DEFAULT_OUT = os.path.join(ROOT, 'assets', 'mascot', 'voice')
DEFAULT_VOICE = 'nPczCjzI2devNBz1zQrb'  # «Marcus» — низкий уверенный мужской голос

# Тон: глубокий, уверенный, чуть хрипловатый «олимпийский» баритон.
VOICE_SETTINGS = {
    'stability': 0.38,
    'similarity_boost': 0.82,
    'style': 0.35,
    'use_speaker_boost': True,
    'speed': 0.95,
}


def api(key, method, path, payload=None, raw=False):
    url = 'https://api.elevenlabs.io/v1' + path
    data = json.dumps(payload).encode('utf-8') if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        'xi-api-key': key,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    })
    with urllib.request.urlopen(req, timeout=120) as resp:
        body = resp.read()
        return body if raw else json.loads(body.decode('utf-8'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--key', default=os.environ.get('ELEVENLABS_API_KEY', ''))
    ap.add_argument('--voice', default=os.environ.get('ELEVEN_VOICE_ID', DEFAULT_VOICE))
    ap.add_argument('--model', default=os.environ.get('ELEVEN_MODEL_ID', 'eleven_multilingual_v2'))
    ap.add_argument('--lines', default=os.path.join(HERE, 'lines.json'))
    ap.add_argument('--out', default=DEFAULT_OUT)
    ap.add_argument('--only', default='')
    ap.add_argument('--force', action='store_true')
    args = ap.parse_args()

    if not args.key:
        print('ELEVENLABS_API_KEY не задан. Добавь ключ в переменную окружения и запусти скрипт снова:')
        print('  PowerShell:  $env:ELEVENLABS_API_KEY="sk_..."; python design/mascot/voice/generate_voice_elevenlabs.py')
        print('API-ключ не хранится в проекте и не попадает в git.')
        sys.exit(2)

    os.makedirs(args.out, exist_ok=True)
    lines = json.load(open(args.lines, encoding='utf-8'))
    only = set(x.strip() for x in args.only.split(',') if x.strip())

    try:
        voices = api(args.key, 'GET', '/voices')
        names = {v.get('voice_id'): v.get('name', '?') for v in voices.get('voices', [])}
        print('voices available:', len(names), '| selected:', names.get(args.voice, args.voice))
    except urllib.error.HTTPError as e:
        print('ElevenLabs API error', e.code, e.read()[:300])
        sys.exit(1)

    ok = fail = skip = 0
    for e in lines:
        cid, text = e['id'], e['text'].strip()
        if only and cid not in only:
            continue
        path = os.path.join(args.out, cid + '.mp3')
        if os.path.exists(path) and os.path.getsize(path) > 2000 and not args.force:
            skip += 1
            continue
        done = False
        for attempt in range(3):
            try:
                body = api(args.key, 'POST', f'/text-to-speech/{args.voice}?output_format=mp3_44100_128', {
                    'text': text,
                    'model_id': args.model,
                    'voice_settings': VOICE_SETTINGS,
                }, raw=True)
                if len(body) < 1500:
                    raise RuntimeError('too small audio: %d' % len(body))
                with open(path, 'wb') as f:
                    f.write(body)
                print('ok', cid, len(body) // 1024, 'KB')
                ok += 1
                done = True
                break
            except urllib.error.HTTPError as ex:
                detail = ex.read()[:200]
                print('retry', cid, ex.code, detail)
                time.sleep(1.5 + attempt)
            except Exception as ex:  # noqa: BLE001
                print('retry', cid, ex)
                time.sleep(1.5 + attempt)
        if not done:
            fail += 1
    print(f'done: ok={ok} skip={skip} fail={fail}. Next: node design/mascot/voice/build_manifest.cjs')
    if fail:
        sys.exit(1)


if __name__ == '__main__':
    main()
