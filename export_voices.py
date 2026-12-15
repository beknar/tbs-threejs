"""Install the licensed Human Vocals Vol1 recordings in the local game build."""
from array import array
from math import sqrt
from pathlib import Path
import subprocess
import sys
import wave

library = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(
    r"I:\game assets\complete rpg creator bundle\human vocals vol 1\Human Vocals Vol1\Women")
out = Path(__file__).resolve().parent / "public" / "local"
out.mkdir(parents=True, exist_ok=True)

# Three short impacts and one defeat take per class.
for role, actor, prefix, takes in [
    ("soldier", "Lauren", "Soldier_Lauren", ["Pain_02", "Sharp_Pain_07", "Pain_11", "Death_06"]),
    ("mage", "Olivia", "Hero_Olivia", ["Sharp_Pain_2", "Pain_1", "Sharp_Pain_5", "Death_11"]),
    ("martial", "Sarah", "Sarah_Fighter", ["Hit_1", "Hit_2", "Hit_4", "Death_2"]),
    ("medic", "Amber", "NPC_Amber", ["Pain_3", "Sharp_Pain_2", "Pain_4", "Death_5"]),
]:
    for event, take in zip(["hurt0", "hurt1", "hurt2", "death"], takes):
        source, = (library / actor / "WAV").rglob(f"{prefix}_{take}.wav")
        pcm = array("h", subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(source), "-ac", "1", "-ar", "44100",
            "-f", "s16le", "-"]))
        # Match the original hurt clip's -19 dB RMS while reserving peak headroom.
        rms = sqrt(sum(x*x for x in pcm) / len(pcm))
        gain = min(3677 / rms, 26000 / max(map(abs, pcm)))
        path = out / f"{role}-{event}.wav"
        with wave.open(str(path), "wb") as dest:
            dest.setparams((1, 2, 44100, 0, "NONE", ""))
            dest.writeframes(array("h", (round(x*gain) for x in pcm)).tobytes())
        print(path.name, round(len(pcm)/44100, 2), "s")
