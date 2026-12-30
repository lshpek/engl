from __future__ import annotations

import argparse
import csv
import io
import json
import time
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

NGSL_STATS_URL = "https://www.newgeneralservicelist.com/s/NGSL_12_stats.csv"
NGSL_S_STATS_URL = "https://www.newgeneralservicelist.com/s/NGSL-Spoken_12_stats.csv"
SUBTLEX_ZIP_URL = (
    "https://www.ugent.be/pp/experimentele-psychologie/en/research/documents/"
    "subtlexus/subtlexus5.zip"
)


def _fetch_bytes(url: str, timeout: int = 120, retries: int = 3) -> bytes:
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "BringlStage2Pipeline/1.0"})
            return urllib.request.urlopen(req, timeout=timeout).read()
        except Exception as exc:
            last_error = exc
            if attempt + 1 < retries:
                time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"Failed to download {url}: {last_error}")


def _infer_cefr_from_rank(rank: int) -> str:
    if rank <= 300:
        return "A0"
    if rank <= 800:
        return "A1"
    if rank <= 1600:
        return "A2"
    if rank <= 2809:
        return "B1"
    return "B2"


def parse_ngsl_stats_csv(text: str, *, rank_column: str, max_items: int = 2809) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in csv.DictReader(io.StringIO(text)):
        lemma = (raw.get("Lemma") or raw.get("lemma") or "").strip().lower()
        rank_raw = (raw.get(rank_column) or raw.get("Rank") or "").strip()
        if not lemma or lemma in seen or not rank_raw.isdigit():
            continue
        rank = int(rank_raw)
        seen.add(lemma)
        rows.append(
            {
                "word": lemma,
                "pos": "word",
                "rank": rank,
                "cefr_level": _infer_cefr_from_rank(rank),
            }
        )
    rows.sort(key=lambda r: int(r["rank"]))
    return rows[:max_items]


def parse_subtlex_zip(raw_zip: bytes, *, max_items: int = 5000) -> list[dict[str, Any]]:
    archive = zipfile.ZipFile(io.BytesIO(raw_zip))
    text = archive.read("SUBTLEXusrawdata.dat").decode("latin-1", "replace")
    entries: list[tuple[str, int]] = []
    for line in text.splitlines()[1:]:
        parts = line.split("\t")
        if len(parts) < 3:
            continue
        word = parts[0].strip().lower()
        if not word or word.startswith(("-", "[")) or not word.isalpha():
            continue
        if parts[1].strip().isdigit():
            entries.append((word, int(parts[1])))
    entries.sort(key=lambda pair: (-pair[1], pair[0]))
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for word, _freq in entries:
        if word in seen:
            continue
        seen.add(word)
        rank = len(out) + 1
        out.append(
            {
                "word": word,
                "pos": "word",
                "rank": rank,
                "cefr_level": _infer_cefr_from_rank(rank),
            }
        )
        if len(out) >= max_items:
            break
    return out


def _write_csv(rows: list[dict[str, Any]], out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=["word", "pos", "rank", "cefr_level"])
        writer.writeheader()
        writer.writerows(rows)


def fetch_all_open_lists(
    out_dir: Path,
    *,
    ngsl_max: int = 2809,
    ngsl_s_max: int = 721,
    subtlex_max: int = 5000,
) -> dict[str, Any]:
    ngsl_rows = parse_ngsl_stats_csv(
        _fetch_bytes(NGSL_STATS_URL).decode("utf-8-sig", "replace"),
        rank_column="SFI Rank",
        max_items=ngsl_max,
    )
    ngsl_s_rows = parse_ngsl_stats_csv(
        _fetch_bytes(NGSL_S_STATS_URL).decode("utf-8-sig", "replace"),
        rank_column="Rank",
        max_items=ngsl_s_max,
    )
    subtlex_rows = parse_subtlex_zip(_fetch_bytes(SUBTLEX_ZIP_URL, timeout=180), max_items=subtlex_max)

    _write_csv(ngsl_rows, out_dir / "ngsl_12.csv")
    _write_csv(ngsl_s_rows, out_dir / "ngsl_s_12.csv")
    _write_csv(subtlex_rows, out_dir / "subtlex_us_top5000.csv")
    return {
        "out_dir": str(out_dir),
        "ngsl_count": len(ngsl_rows),
        "ngsl_s_count": len(ngsl_s_rows),
        "subtlex_count": len(subtlex_rows),
        "note": "Place licensed PHaVE / ACL CSV files in the same folder if enriching those layers.",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Download open NGSL, NGSL-S and SUBTLEX-US CSVs.")
    parser.add_argument("--out-dir", type=Path, default=Path("data/pipeline/raw"))
    parser.add_argument("--subtlex-max", type=int, default=5000)
    args = parser.parse_args()
    summary = fetch_all_open_lists(args.out_dir, subtlex_max=args.subtlex_max)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
