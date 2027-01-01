"""Build the @calgarydaily reel sound library with the ElevenLabs API.

Usage: python scripts/ops/sfx/generate.py scripts/ops/sfx/library.json [name,name]
Needs ELEVENLABS_API_KEY. Writes sfx-out/<name>.mp3: sound effects via
/v1/sound-generation, instrumental music beds via /v1/music.
"""
import json, os, sys, time, urllib.request, urllib.error

spec = json.load(open(sys.argv[1]))
only = set(sys.argv[2].split(",")) if len(sys.argv) > 2 and sys.argv[2] else None
key = os.environ["ELEVENLABS_API_KEY"].strip()
os.makedirs("sfx-out", exist_ok=True)
fails = 0
for item in spec["items"]:
    name = item["name"]
    if only and name not in only:
        continue
    if item["kind"] == "music":
        url = "https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128"
        body = {"prompt": item["prompt"], "music_length_ms": int(item["seconds"] * 1000),
                "force_instrumental": True, "model_id": item.get("model", "music_v1")}
    else:
        url = "https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128"
        body = {"text": item["prompt"], "duration_seconds": item["seconds"],
                "prompt_influence": item.get("influence", 0.5), "loop": item.get("loop", False)}
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    t0 = time.time()
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                open(os.path.join("sfx-out", name + ".mp3"), "wb").write(r.read())
            print(f"{name} ok {time.time()-t0:.1f}s", flush=True)
            break
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")[:300]
            print(f"{name}: HTTP {e.code} {msg}", flush=True)
            if e.code in (401, 402, 403):
                sys.exit(1)
            time.sleep(5 * (attempt + 1))
    else:
        fails += 1
print(f"done, {fails} failed")
