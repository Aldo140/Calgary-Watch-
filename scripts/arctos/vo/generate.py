"""Generate voiceover lines with the ElevenLabs API.

Usage: python scripts/arctos/vo/generate.py <script.json> [voice,voice]
Needs ELEVENLABS_API_KEY. Writes vo-out/<name>/<voice>/<NN>.mp3, one file per line.
"""
import json, os, sys, time, urllib.request

spec = json.load(open(sys.argv[1]))
pick = sys.argv[2].split(",") if len(sys.argv) > 2 and sys.argv[2] else list(spec["voices"])
key = os.environ["ELEVENLABS_API_KEY"].strip()
print(f"key check: starts with sk_ = {key.startswith('sk_')}, length {len(key)}", flush=True)
lines = spec["lines"]
for name in pick:
    vid = spec["voices"].get(name, name)
    out = os.path.join("vo-out", spec["name"], name)
    os.makedirs(out, exist_ok=True)
    for i, text in enumerate(lines):
        body = {
            "text": text,
            "model_id": spec.get("model", "eleven_multilingual_v2"),
            "previous_text": " ".join(lines[max(0, i - 2):i]) or None,
            "next_text": " ".join(lines[i + 1:i + 3]) or None,
            "voice_settings": spec.get("settings", {"stability": 0.45, "similarity_boost": 0.8, "style": 0.15, "use_speaker_boost": True}),
        }
        req = urllib.request.Request(
            f"https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128",
            data=json.dumps(body).encode(),
            headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
        )
        t0 = time.time()
        done = False
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=90) as r:
                    open(os.path.join(out, f"{i:02d}.mp3"), "wb").write(r.read())
                done = True
                break
            except urllib.error.HTTPError as e:
                msg = e.read().decode(errors="replace")[:300]
                print(f"{name} line {i}: HTTP {e.code} {msg}")
                if e.code in (401, 402, 403) or "invalid_api_key" in msg or "api_key" in msg:
                    sys.exit(1)
                time.sleep(3 * (attempt + 1))
        if not done:
            sys.exit(f"{name} line {i} failed")
        print(f"{name} {i:02d} ok {time.time()-t0:.1f}s", flush=True)
