"""Generate + standardize the 7 non-clinical Persian guidance MP3s (Phase 11).

Texts mirror NONCLINICAL_AUDIO_SCRIPTS in src/lib/moca/multimedia.ts (source of truth).
Voice: Piper fa_IR-amir-medium (adult male, local, no external service), calm delivery.
Standardization via bundled FFmpeg: loudnorm -16 LUFS / -1.5 dBTP, mono 44.1 kHz, MP3 128k.
Original synthesized WAV masters are kept under uploads/moca-audio-masters/ (private, never
modified after generation); MP3 deliveries go to public/moca-assets/{interface,practice}/.
Writes docs/moca/audio-inventory.json with hashes, durations and measurements.

Run: python scripts/prepare-moca-audio.py
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VOICE = os.environ.get("PIPER_FA_VOICE", r"C:\Users\Administrator\AppData\Local\Temp\2\opencode\piper-fa\fa_IR-amir-medium.onnx")

SCRIPTS = [
    ("welcome-message", "interface", "به ارزیابی شناختی مونترال خوش آمدید. در این آزمون کوتاه، چند تمرین ساده برای بررسی توجه، حافظه، زبان و جهت‌یابی انجام می‌شود. لازم نیست نگران باشید؛ اگر خسته شدید، می‌توانید کمی استراحت کنید و بعد ادامه دهید."),
    ("microphone-setup", "interface", "حالا میکروفون را بررسی می‌کنیم. لطفاً چند کلمه با صدای معمولی صحبت کنید تا مطمئن شویم صدای شما به‌خوبی شنیده می‌شود. اگر صدایی شنیده نشد، می‌توانید پاسخ‌ها را تایپ کنید."),
    ("speaker-setup", "interface", "یک صدای نمونه پخش می‌شود. اگر آن را شنیدید، دکمه‌ی شنیدم را بزنید. اگر صدایی نشنیدید، صدای دستگاه را بیشتر کنید یا هدفون وصل کنید."),
    ("drawing-practice", "practice", "در این تمرین کوتاه، یک شکل ساده روی صفحه بکشید؛ مثلاً یک خانه یا یک ستاره. نگران درست بودن آن نباشید؛ فقط تمرین است تا با صفحه آشنا شوید."),
    ("touchscreen-practice", "practice", "حالا نقاط روی صفحه را به ترتیب شماره لمس کنید و آن‌ها را به هم وصل کنید. نقطه‌ی درست بعدی مشخص نمی‌شود؛ فقط به ترتیب شماره‌ها پیش بروید."),
    ("technical-error-notification", "interface", "متأسفانه در پخش یا ضبط صدا مشکلی پیش آمد. متن دستور روی صفحه نمایش داده می‌شود و می‌توانید پاسخ را تایپ کنید. این مشکل هیچ اثری بر نتیجه‌ی شما ندارد و متخصص آن را بررسی می‌کند."),
    ("assessment-completion", "interface", "ارزیابی امروز به پایان رسید. از همکاری شما سپاسگزاریم. نتیجه پس از بررسی متخصص در پرونده‌ی شما ثبت می‌شود و متخصص آن را با شما در میان می‌گذارد."),
]


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def ffmpeg_exe() -> str:
    import imageio_ffmpeg

    return imageio_ffmpeg.get_ffmpeg_exe()


def probe_duration_ms(ff: str, path: str) -> int | None:
    out = subprocess.run([ff, "-i", path], capture_output=True, text=True, encoding="utf-8", errors="replace")
    text = out.stderr
    for line in text.splitlines():
        if "Duration:" in line:
            t = line.split("Duration:")[1].split(",")[0].strip()
            h, m, s = t.split(":")
            return int((int(h) * 3600 + int(m) * 60 + float(s)) * 1000)
    return None


def main() -> int:
    if not os.path.exists(VOICE):
        print(f"BLOCKED: Piper voice not found at {VOICE} (set PIPER_FA_VOICE)")
        return 2
    from piper import PiperVoice, SynthesisConfig

    voice = PiperVoice.load(VOICE)
    ff = ffmpeg_exe()
    master_dir = os.path.join(ROOT, "uploads", "moca-audio-masters")
    os.makedirs(master_dir, exist_ok=True)
    inventory = []
    for script_id, area, text in SCRIPTS:
        dest_dir = os.path.join(ROOT, "public", "moca-assets", area)
        os.makedirs(dest_dir, exist_ok=True)
        dest = os.path.join(dest_dir, f"{script_id}.mp3")
        master = os.path.join(master_dir, f"{script_id}.wav")
        chunks = list(voice.synthesize(text, syn_config=SynthesisConfig(length_scale=1.0)))
        rate = chunks[0].sample_rate if chunks else 22050
        data = b"".join(c.audio_int16_bytes for c in chunks)
        with wave.open(master, "wb") as wf:
            wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(rate)
            wf.writeframes(data)
        # loudnorm two-pass would need analysis; single-pass loudnorm with measured fallback is fine here
        cmd = [
            ff, "-y", "-i", master,
            "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ac", "1", "-ar", "44100", "-codec:a", "libmp3lame", "-b:a", "128k",
            dest,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if res.returncode != 0 or not os.path.exists(dest):
            print(f"FAIL {script_id}: ffmpeg error\n{res.stderr[-500:]}")
            return 1
        duration = probe_duration_ms(ff, dest)
        # silence/clipping quick QC on the master via wave samples
        import struct
        samples = struct.unpack(f"<{len(data)//2}h", data)
        peak = max((abs(s) for s in samples), default=0)
        silent = sum(1 for s in samples if abs(s) < 300) / max(1, len(samples))
        row = {
            "scriptId": script_id,
            "textFa": text,
            "filePath": f"/moca-assets/{area}/{script_id}.mp3",
            "masterPath": f"uploads/moca-audio-masters/{script_id}.wav (private)",
            "format": "mp3 128k mono 44.1kHz loudnorm -16 LUFS/-1.5dBTP",
            "durationMs": duration,
            "bytes": os.path.getsize(dest),
            "sha256": sha256(dest),
            "masterSha256": sha256(master),
            "masterPeak": peak,
            "masterSilenceRatio": round(silent, 4),
            "classification": "nonclinical-interface" if area == "interface" else "nonclinical-practice",
        }
        inventory.append(row)
        print(f"OK {script_id}: {duration}ms {row['bytes']//1024}KB peak={peak} silence={silent:.2%}")
    out = os.path.join(ROOT, "docs", "moca", "audio-inventory.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(inventory, f, ensure_ascii=False, indent=1)
    print(f"inventory written: {out} ({len(inventory)} files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
