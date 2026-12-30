from __future__ import annotations

import argparse
import csv
import io
import json
import re
import time
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

CONTENT_DIR = Path(__file__).resolve().parent / "content"
UNITS_DIR = CONTENT_DIR / "units"
RANKS_PATH = CONTENT_DIR / "frequency_ranks.json"

NGSL_STATS_URL = "https://www.newgeneralservicelist.com/s/NGSL_12_stats.csv"
NGSL_S_STATS_URL = "https://www.newgeneralservicelist.com/s/NGSL-Spoken_12_stats.csv"
SUBTLEX_ZIP_URL = (
    "https://www.ugent.be/pp/experimentele-psychologie/en/research/documents/"
    "subtlexus/subtlexus5.zip"
)
SOURCE_URLS = {"subtlex": SUBTLEX_ZIP_URL, "ngsl_s": NGSL_S_STATS_URL, "ngsl": NGSL_STATS_URL}
PRIORITY = ("subtlex", "ngsl_s", "ngsl")
STOPWORDS = frozenset(
    "i you we it he she they them me us him her my your our their the a an to on of in with for at "
    "is am are was were be been being and or from by that this these those as not let do does did "
    "have has had will would could should must might can may shall what who whom whose which when "
    "where why how about into over under again i'd i'm i've it's we're you're they're what's that's".split()
)


def _fetch(url: str, timeout: int = 120, retries: int = 3) -> bytes:
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "BringlContentBuilder/1.0"})
            return urllib.request.urlopen(request, timeout=timeout).read()
        except Exception as exc:  # network failures are retried, then reported
            last_error = exc
            if attempt + 1 < retries:
                time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"Could not download {url}: {last_error}")


def _parse_stats(text: str, rank_column: str) -> dict[str, int]:
    ranks: dict[str, int] = {}
    for row in csv.DictReader(io.StringIO(text)):
        lemma = (row.get("Lemma") or "").strip().lower()
        raw_rank = (row.get(rank_column) or "").strip()
        if lemma and raw_rank.isdigit():
            ranks[lemma] = int(raw_rank)
    return ranks


def _parse_subtlex(raw: bytes) -> dict[str, int]:
    archive = zipfile.ZipFile(io.BytesIO(raw))
    text = archive.read("SUBTLEXusrawdata.dat").decode("latin-1", "replace")
    entries: list[tuple[str, int]] = []
    for line in text.splitlines()[1:]:
        parts = line.split("\t")
        if len(parts) < 3:
            continue
        word = parts[0].strip().lower()
        if not word or word.startswith(("-", "[")):
            continue
        if parts[1].strip().lstrip("-").isdigit():
            entries.append((word, int(parts[1])))
    entries.sort(key=lambda pair: (-pair[1], pair[0]))
    ranks: dict[str, int] = {}
    for position, (word, _count) in enumerate(entries, start=1):
        ranks.setdefault(word, position)
    return ranks


def collect_headwords(units_dir: Path = UNITS_DIR) -> list[str]:
    headwords: list[str] = []
    for path in sorted(units_dir.glob("*.json")):
        unit = json.loads(path.read_text(encoding="utf-8"))
        headwords.extend(str(item["headword"]).strip().lower() for item in unit["lexicon_items"])
    if len(headwords) != len(set(headwords)):
        raise ValueError("headwords must be unique across curated content units")
    return headwords


def _lookup_exact(headword: str, tables: dict[str, dict[str, int]]) -> dict[str, Any] | None:
    candidates = [headword]
    stripped = re.sub(r"[^\w\s'\-]", "", headword).strip()
    if stripped and stripped != headword:
        candidates.append(stripped)
    for candidate in candidates:
        for source in PRIORITY:
            rank = tables[source].get(candidate)
            if rank is not None:
                return {"rank": rank, "basis": source}
    return None


def _proxy_rank(headword: str, tables: dict[str, dict[str, int]]) -> dict[str, Any] | None:
    words = [word for word in re.findall(r"[a-z']+", headword) if word not in STOPWORDS]
    for source in PRIORITY:
        candidates = [(tables[source][word], word) for word in words if word in tables[source]]
        if candidates:
            rank, word = max(candidates)
            return {"rank": rank, "basis": f"{source}:proxy:{word}"}
    return None


def build_rank_index(
    headwords: list[str],
    subtlex: dict[str, int],
    ngsl_s: dict[str, int],
    ngsl: dict[str, int],
) -> dict[str, dict[str, Any]]:
    tables = {"subtlex": subtlex, "ngsl_s": ngsl_s, "ngsl": ngsl}
    ranks: dict[str, dict[str, Any]] = {}
    missing: list[str] = []
    for headword in headwords:
        record = _lookup_exact(headword, tables) or _proxy_rank(headword, tables)
        if record is None:
            missing.append(headword)
            continue
        ranks[headword] = record
    if missing:
        raise ValueError(f"could not resolve frequency ranks for: {missing}")
    return ranks


def refresh_frequency_ranks(units_dir: Path = UNITS_DIR, output: Path = RANKS_PATH) -> dict[str, Any]:
    headwords = collect_headwords(units_dir)
    subtlex = _parse_subtlex(_fetch(SUBTLEX_ZIP_URL, timeout=180))
    ngsl_s = _parse_stats(_fetch(NGSL_S_STATS_URL).decode("utf-8-sig", "replace"), "Rank")
    ngsl = _parse_stats(_fetch(NGSL_STATS_URL).decode("utf-8-sig", "replace"), "SFI Rank")
    ranks = build_rank_index(headwords, subtlex, ngsl_s, ngsl)
    payload: dict[str, Any] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "priority": list(PRIORITY),
        "sources": SOURCE_URLS,
        "note": (
            "SUBTLEX-US is used first. For multiword chunks the rarest content-word "
            "SUBTLEX rank is a transparent frequency-band proxy."
        ),
        "ranks": ranks,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(output)
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Refresh the vendored SUBTLEX/NGSL rank snapshot.")
    parser.add_argument("--units-dir", type=Path, default=UNITS_DIR)
    parser.add_argument("--output", type=Path, default=RANKS_PATH)
    args = parser.parse_args()
    payload = refresh_frequency_ranks(args.units_dir, args.output)
    print(f"Wrote {len(payload['ranks'])} frequency ranks to {args.output}")


if __name__ == "__main__":
    main()
