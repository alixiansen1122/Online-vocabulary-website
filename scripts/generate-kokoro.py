"""Generate and validate the reader's Kokoro v1 word clips. See docs/pronunciation.md."""
import argparse
import concurrent.futures
import hashlib
import json
import re
import time
from pathlib import Path

import lameenc
import miniaudio
import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/word-audio"
INDEX = ROOT / "src/data/word-audio.json"
VOICES = {"us": "af_heart", "uk": "bf_emma"}
SR = 24000
MODEL_SHA = "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a"
VOICES_SHA = "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def phones(ipa, accent):
    # The book uses conventional learner stress (before the onset).
    # Kokoro was trained with stress immediately before the vowel.
    text = ipa.strip("/").replace("tʃ", "ʧ").replace("dʒ", "ʤ")
    for pair, code in zip(("eɪ", "aɪ", "ɔɪ", "aʊ", "oʊ", "əʊ"), "AIYWOQ"):
        text = text.replace(pair, code)
    if accent == "us":
        text = text.replace("ɝ", "ɜr").replace("ɚ", "ər").replace("ː", "")
    else:
        text = text.replace("æ", "a").replace("eə", "ɛː")
    text = text.translate(str.maketrans({"e": "ɛ", "g": "ɡ", "r": "ɹ"}))
    vowels = "AIYWOQaɛɪiɑɔɒʊuəɜʌæ"
    consonants = "[^" + vowels + "ˌˈ ]*"
    text = re.sub("([ˌˈ])(" + consonants + ")", r"\2\1", text)
    if "ˈ" not in text:
        text = re.sub("[" + vowels + "]", r"ˈ\g<0>", text, count=1)
    return text + "."


def catalog():
    book = json.loads((ROOT / "src/data/bbdc-yszch.json").read_text(encoding="utf-8"))
    terms = {}
    for chapter in book["chapters"]:
        for w in chapter["words"]:
            key = w["term"].lower().strip()
            pair = [phones(w["phonetic" + a.title()], a) for a in VOICES]
            # Emma's period intonation can add a trailing vowel on these short prompts.
            if key in {"refuse", "lead", "record", "crust", "test", "pest", "cost", "chest", "suppose", "spade"}:
                pair[1] = pair[1].removesuffix(".")
            if terms.setdefault(key, pair) != pair:
                raise ValueError(f"{key}: different senses require separate recordings")
    return terms


def encode(samples):
    if not np.all(np.isfinite(samples)):
        raise ValueError("Invalid signal")
    # Keep quiet onsets and final fricatives, trim only surplus silence.
    speech = np.flatnonzero(np.abs(samples) > 0.002)
    if not speech.size:
        raise ValueError("Silent clip")
    samples = samples[max(0, speech[0]-1440):speech[-1]+2400]
    gain = min(0.82 / np.abs(samples).max(), 0.115 / np.sqrt(np.mean(samples**2)))
    pcm = (samples * gain * 32767).astype("<i2")
    enc = lameenc.Encoder()
    enc.set_bit_rate(64)
    enc.set_in_sample_rate(SR)
    enc.set_channels(1)
    enc.set_quality(2)
    return bytes(enc.encode(pcm.tobytes()) + enc.flush())


def validate(buf):
    audio = miniaudio.decode(buf, output_format=miniaudio.SampleFormat.FLOAT32, nchannels=1, sample_rate=SR)
    samples = np.asarray(audio.samples)
    rms = np.sqrt(np.mean(samples**2))
    if not (0.18 < audio.duration < 4 and 0.012 < rms < 0.32 and np.abs(samples).max() < 1):
        raise ValueError(f"Bad audio: {audio.duration:.3f}s, RMS {rms:.4f}, peak {np.abs(samples).max()}")
    return audio.duration


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, default=ROOT / ".cache/heart")
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--sample", action="store_true")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    terms = catalog()
    if args.sample:
        terms = {k: terms[k] for k in ["atmosphere", "hydrosphere", "lithosphere", "lead", "bow", "desert", "refuse", "oxygen", "El Niño".lower(), "carbon dioxide", "core", "crust", "record"]}
    if not args.verify:
        model = args.model_dir / "kokoro-v1.0.onnx"
        bank = args.model_dir / "voices-v1.0.bin"
        if digest(model.read_bytes()) != MODEL_SHA or digest(bank.read_bytes()) != VOICES_SHA:
            raise ValueError("Unexpected model or voice bank")
        vocab = json.loads((args.model_dir / "config.json").read_text(encoding="utf-8"))["vocab"]
        opts = ort.SessionOptions()
        opts.inter_op_num_threads = opts.intra_op_num_threads = 1
        session = ort.InferenceSession(str(model), opts, providers=["CPUExecutionProvider"])
        with np.load(bank, allow_pickle=False) as data:
            voices = {k: data[v] for k, v in VOICES.items()}
    for a in VOICES:
        (OUT / a).mkdir(exist_ok=True, parents=True)

    def render(job):
        (term, accent), ph = job
        key = digest(("v1|" + VOICES[accent] + "|" + term + "|" + ph).encode())[:16]
        file = OUT / accent / (key + ".mp3")
        try:
            if args.verify or file.exists():
                buf = file.read_bytes()
            else:
                ids = [vocab[c] for c in ph]
                raw = session.run(None, {
                    "input_ids": np.array([[0, *ids, 0]], dtype=np.int64),
                    "style": voices[accent][len(ids)-1],
                    "speed": np.array([1.0], dtype=np.float32),
                })[0].ravel()
                buf = encode(raw)
            duration = validate(buf)
            if not args.verify and not file.exists():
                file.write_bytes(buf)
            if args.sample:
                print(term, accent, ph, key, round(duration, 3), flush=True)
            return key, len(buf), duration
        except Exception as e:
            raise ValueError(f"{term} {accent} {ph}: {e}") from e

    jobs = [((k, a), p) for k, pair in terms.items() for a, p in zip(VOICES, pair, strict=True)]
    started = time.monotonic()
    manifest = {k: [] for k in terms}
    durations = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        for i, (key, size, duration) in enumerate(pool.map(render, jobs)):
            manifest[jobs[i][0][0]].extend([key, size])
            durations.append(duration)
            if (i + 1) % 250 == 0:
                print(i+1, "/", len(jobs), round(time.monotonic()-started, 1), "s", flush=True)
    print("Clips", len(jobs), "seconds min/median/max", min(durations), np.median(durations), max(durations))
    if not args.sample:
        if args.verify:
            if json.loads(INDEX.read_text(encoding="utf-8")) != manifest:
                raise ValueError("Stale word audio index")
        else:
            INDEX.write_text(json.dumps(manifest, ensure_ascii=False, indent=None, separators=(",", ":")).replace("],", "],\n")+"\n", encoding="utf-8")


if __name__ == "__main__":
    main()
