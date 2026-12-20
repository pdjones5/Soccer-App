#!/usr/bin/env python3
"""
Make the coach's voice clips (the "Daniel" British voice).

The app plays a recorded clip for every line it says. This script reads
drills.json, works out every line the app can say, and makes an MP3 for any
line that doesn't have one yet. It also writes audio/voice/clips.json, which
tells the app which file goes with which line, and deletes clips that are no
longer used.

Run it after adding or changing drills (names, cues or calls). Lines with no
clip still work: the app falls back to the iPad's built-in voice.

This is a developer tool. Nothing from it ships in the app except the MP3s
and clips.json. It needs (one time, on the computer that runs it):
  - Python 3, ffmpeg
  - pip install kokoro-onnx soundfile
  - kokoro-v1.0.onnx and voices-v1.0.bin from
    https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
    (pass their folder with --model-dir)

Usage:
  python3 tools/make_voice_clips.py --model-dir /path/to/kokoro-files
"""

import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path

VOICE = "bm_daniel"   # British male. The only voice used.
SPEED = 1.0
SHORT_SPEED = 1.2
ROOT = Path(__file__).resolve().parent.parent
CLIP_DIR = ROOT / "audio" / "voice"

# Lines the app's code says (js/runner.js and the checklist in js/checks.js).
# If you change a line there, change it here too and run this script again.
FIXED_LINES = [
    "Right foot. Get ready.", "Left foot. Get ready.", "Both feet. Get ready.",
    "Switch feet. Left foot next.", "Switch feet. Right foot next.",
    "Go!", "Ten seconds left.", "Done.", "Ready.",
    "Get ready.", "Switch feet.", "Time.",
    # Routines (js/main.js and js/runner.js)
    "Here's today's routine.", "That's the routine.", "Rest. Next up.",
    # Setup check (SETUP_LINES in js/setup-check.js)
    "Stand on the start spot, facing the iPad.",
    "Your feet aren't in the picture. Move the stand back, or tilt the iPad down.",
    "Your hips aren't in the picture. Move the stand back, or tilt the iPad up.",
    "Move the stand a little closer.", "Move the stand back a little.",
    "From behind the iPad, turn it a little to the left.",
    "From behind the iPad, turn it a little to the right.",
    "Tilt the iPad down a little.", "Tilt the iPad up a little.",
    "Move the stand round so it's straight in front of the mat.",
    "Setup's good.",
]


def all_lines(drills_file):
    data = json.loads(drills_file.read_text())
    drills = data.get("drills", [])
    lines = list(FIXED_LINES)
    # Rep counts and the 3-2-1 countdown are said as plain numbers.
    most_reps = max([d.get("duration", {}).get("reps", 0) for d in drills] + [20])
    lines += [str(n) for n in range(1, most_reps + 1)]
    for d in drills:
        # The intro read out when Start is tapped (same text as js/runner.js).
        lines.append(d["name"] + ". " + " ".join(d.get("cues", [])))
        lines += d.get("calls", {}).get("say", [])
    return list(dict.fromkeys(lines))   # remove duplicates, keep order


def file_name(line):
    slug = re.sub(r"[^a-z0-9]+", "-", line.lower()).strip("-")[:40] or "clip"
    return slug + "-" + hashlib.sha1(line.encode()).hexdigest()[:6] + ".mp3"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", required=True, help="folder with kokoro-v1.0.onnx and voices-v1.0.bin")
    args = parser.parse_args()

    import soundfile as sf
    from kokoro_onnx import Kokoro
    model_dir = Path(args.model_dir)
    # Either the full voices file, or one cut down to just Daniel (voices-daniel.bin).
    voices = model_dir / "voices-daniel.bin"
    if not voices.exists():
        voices = model_dir / "voices-v1.0.bin"
    kokoro = Kokoro(str(model_dir / "kokoro-v1.0.onnx"), str(voices))

    CLIP_DIR.mkdir(parents=True, exist_ok=True)
    lines = all_lines(ROOT / "drills.json")
    clips = {}
    made = 0
    for line in lines:
        name = file_name(line)
        clips[line] = name
        target = CLIP_DIR / name
        if target.exists():
            continue
        # Short cues (numbers, "Go!", calls) are said a bit quicker so they fit the beat.
        speed = SHORT_SPEED if len(line.split()) <= 3 else SPEED
        audio, rate = kokoro.create(line, voice=VOICE, speed=speed, lang="en-gb")
        with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
            sf.write(wav.name, audio, rate)
            # Mono MP3, a little louder and evened out so cues carry across the room.
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav.name,
                            # Trim silence at the start and end, then even out the volume.
                            "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                                   "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                                   "loudnorm=I=-14:TP=-1.5",
                            "-ac", "1", "-ar", "24000",
                            "-b:a", "64k", str(target)], check=True)
        made += 1
        print("made:", line)

    # Remove clips no longer used.
    removed = 0
    for old in CLIP_DIR.glob("*.mp3"):
        if old.name not in clips.values():
            old.unlink()
            removed += 1

    (CLIP_DIR / "clips.json").write_text(json.dumps(
        {"voice": VOICE, "clips": clips}, indent=1, ensure_ascii=False) + "\n")
    print(f"{len(clips)} lines, {made} new clips, {removed} old clips removed.")


if __name__ == "__main__":
    main()
