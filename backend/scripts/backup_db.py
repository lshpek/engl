import argparse
import sqlite3
from datetime import datetime, timezone
from pathlib import Path


def verify_sqlite_integrity(db_path: Path) -> None:
    conn = sqlite3.connect(str(db_path))
    try:
        row = conn.execute("PRAGMA integrity_check;").fetchone()
        status = str(row[0] if row else "").lower()
        if status != "ok":
            raise RuntimeError(f"SQLite integrity check failed for {db_path}: {status}")
    finally:
        conn.close()


def backup_sqlite_db(
    source_db: Path,
    backup_dir: Path,
    keep_last: int = 14,
) -> Path:
    if not source_db.exists():
        raise FileNotFoundError(f"Database file not found: {source_db}")

    verify_sqlite_integrity(source_db)
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    target = backup_dir / f"app_{stamp}.db"

    src_conn = sqlite3.connect(str(source_db))
    dst_conn = sqlite3.connect(str(target))
    try:
        with dst_conn:
            src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()

    verify_sqlite_integrity(target)

    backups = sorted(backup_dir.glob("app_*.db"))
    if len(backups) > keep_last:
        for old_file in backups[:-keep_last]:
            old_file.unlink(missing_ok=True)

    return target


def main() -> None:
    parser = argparse.ArgumentParser(description="Safe online backup for Grengl SQLite DB.")
    parser.add_argument("--db", type=Path, default=Path("data/app.db"))
    parser.add_argument("--out-dir", type=Path, default=Path("data/backups"))
    parser.add_argument("--keep", type=int, default=14)
    args = parser.parse_args()

    out = backup_sqlite_db(args.db, args.out_dir, keep_last=args.keep)
    print(f"SQLite backup verified and created: {out}")


if __name__ == "__main__":
    main()
