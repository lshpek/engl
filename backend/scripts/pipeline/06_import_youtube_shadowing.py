import argparse
import json
import shutil
import subprocess
from pathlib import Path


def download_youtube_clip(url: str, start_sec: int, duration_sec: int, out_mp3: Path) -> None:
    if shutil.which("yt-dlp") is None or shutil.which("ffmpeg") is None:
        raise RuntimeError("Install yt-dlp and ffmpeg in PATH before importing YouTube clips.")
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    end_sec = start_sec + duration_sec
    cmd = [
        "yt-dlp",
        "--extract-audio",
        "--audio-format",
        "mp3",
        "--audio-quality",
        "48K",
        "--download-sections",
        f"*{start_sec}-{end_sec}",
        "-o",
        str(out_mp3),
        url,
    ]
    subprocess.run(cmd, check=True)


def align_with_whisperx(audio_path: Path, device: str = "cpu") -> list[dict[str, object]]:
    import whisperx

    model = whisperx.load_model("small.en", device=device, compute_type="int8")
    audio = whisperx.load_audio(str(audio_path))
    result = model.transcribe(audio, batch_size=4)

    align_model, metadata = whisperx.load_align_model(language_code="en", device=device)
    aligned = whisperx.align(
        result["segments"],
        align_model,
        metadata,
        audio,
        device=device,
    )
    words: list[dict[str, object]] = []
    for seg in aligned.get("segments", []):
        for w in seg.get("words", []):
            if "start" in w and "end" in w:
                words.append(
                    {
                        "word": str(w.get("word", "")).strip(),
                        "start": round(float(w["start"]), 3),
                        "end": round(float(w["end"]), 3),
                    }
                )
    return words


def main() -> None:
    parser = argparse.ArgumentParser(description="Import B1-C1 YouTube clip for shadowing.")
    parser.add_argument("--url", required=True, help="YouTube video URL")
    parser.add_argument("--start", type=int, default=0, help="Clip start time in seconds")
    parser.add_argument("--duration", type=int, default=20, help="Clip duration in seconds")
    parser.add_argument("--slug", required=True, help="Output clip slug")
    parser.add_argument("--media-dir", type=Path, default=Path("data/media/audio/youtube"))
    args = parser.parse_args()

    out_mp3 = args.media_dir / f"{args.slug}.mp3"
    out_json = args.media_dir / f"{args.slug}.timestamps.json"

    download_youtube_clip(args.url, args.start, args.duration, out_mp3)
    words = align_with_whisperx(out_mp3)
    out_json.write_text(json.dumps(words, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Imported YouTube clip -> {out_mp3} ({len(words)} aligned words)")


if __name__ == "__main__":
    main()
