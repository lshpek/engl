from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path


def build_audio_manifest(bundle_path: Path, out_path: Path, *, skip_tts: bool = True) -> dict[str, object]:
    """Create an audio manifest. With --skip-tts, audio is generated lazily via tts_cache.py."""
    bundle = json.loads(bundle_path.read_text(encoding="utf-8"))
    item_count = len(bundle.get("items", []))
    manifest: dict[str, object] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "mode": "lazy_tts_cache" if skip_tts else "prebuild",
        "bundle_item_count": item_count,
        "entries": {},
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build audio manifest (use --skip-tts for lazy cache).")
    parser.add_argument("--bundle", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=Path("data/pipeline/audio_manifest.json"))
    parser.add_argument("--skip-tts", action="store_true", default=False)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    manifest = build_audio_manifest(args.bundle, args.out, skip_tts=args.skip_tts)
    print(f"Wrote audio manifest ({manifest['mode']}) -> {args.out}")


if __name__ == "__main__":
    main()
