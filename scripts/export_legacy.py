#!/usr/bin/env python3
"""Extract a read-only snapshot of public blog data from a local restored copy."""
import argparse
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys

TABLES = {
    "users": "id username profile image created_at updated_at",
    "articles": "id user_id title body article_picture update_note created_at updated_at",
    "comments": "id article_id user_id content created_at updated_at",
    "tags": "id name description",
    "taggings": "id tag_id taggable_type taggable_id tagger_type tagger_id context created_at",
    "likes": "id article_id comment_id user_id created_at updated_at",
    "relationships": "id follower_id following_id created_at updated_at",
}
ATTACHMENTS = ("active_storage_attachments", "active_storage_blobs")


def sqlite_snapshot(path):
    db = sqlite3.connect(path.resolve(strict=True).as_uri() + "?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("BEGIN")
        if any(db.execute(f"SELECT count(*) FROM {table}").fetchone()[0] for table in ATTACHMENTS):
            raise ValueError
        return {table: [dict(row) for row in db.execute(
            f"SELECT {', '.join(columns.split())} FROM {table} ORDER BY id"
        )] for table, columns in TABLES.items()}
    finally:
        db.close()


def postgres_snapshot(name, socket):
    if not re.fullmatch("[a-z][a-z0-9_]*", name) or not socket.is_absolute() or not socket.is_dir():
        raise ValueError
    queries = ["BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY", "SET LOCAL search_path = pg_catalog"]
    for table in ATTACHMENTS:
        queries.append(f"SELECT count(*) FROM public.{table}")
    for table, fields in TABLES.items():
        queries.append("SELECT coalesce(json_agg(r ORDER BY r.id), '[]') FROM "
                       f"(SELECT {', '.join(fields.split())} FROM public.{table}) r")
    queries.append("ROLLBACK")
    result = subprocess.run(
        ["psql", "-X", "-qAtw", "-v", "ON_ERROR_STOP=1", "-h", str(socket), "-d", name],
        input=";\n".join(queries) + ";\n", stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        check=True, encoding="utf-8", env={"PATH": os.environ["PATH"], "PGCLIENTENCODING": "UTF8"},
    )
    lines = result.stdout.rstrip("\n").split("\n")
    if lines[:2] != ["0", "0"] or len(lines) != len(TABLES) + 2:
        raise ValueError
    return {key: json.loads(line) for key, line in zip(TABLES, lines[2:], strict=True)}


def export(tables, target):
    if target.is_symlink() or target.exists():
        raise ValueError
    document = json.dumps({"format": 1, "tables": tables}, ensure_ascii=False, allow_nan=False)
    with os.fdopen(os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as out:
        out.write(document)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--sqlite", type=Path)
    source.add_argument("--postgres")
    parser.add_argument("--socket", type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    if args.postgres and not args.socket:
        parser.error("A local Unix socket directory is required.")
    tables = sqlite_snapshot(args.sqlite) if args.sqlite else postgres_snapshot(args.postgres, args.socket)
    export(tables, args.output)
    print("Snapshot created. Keep outside version control and review before importing.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, sqlite3.Error, subprocess.SubprocessError, ValueError):
        sys.exit("Export stopped. Check local snapshot, schema, unused Active Storage and destination.")
