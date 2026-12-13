import json
import sqlite3
import subprocess

import pytest

from scripts.export_legacy import ATTACHMENTS, TABLES, export, postgres_snapshot, sqlite_snapshot


def test_only_public_fields_are_exported(tmp_path):
    source = tmp_path / "sample.sqlite3"
    target = tmp_path / "snapshot.json"
    with sqlite3.connect(source) as db:
        for table, fields in TABLES.items():
            db.execute(f"CREATE TABLE {table} ({', '.join(fields.split())}, excluded)")
        for table in ATTACHMENTS:
            db.execute(f"CREATE TABLE {table} (id)")
        db.execute("INSERT INTO users (id, username, excluded) VALUES (1,'筆者','非公開')")
        db.commit()
        before = source.read_bytes()
        snapshot = sqlite_snapshot(source)
        export(snapshot, target)
        assert target.stat().st_mode & 0o077 == 0
        assert source.read_bytes() == before
        assert json.loads(target.read_text())["tables"] == snapshot
        assert "非公開" not in target.read_text()
        assert set(snapshot["users"][0]) == set(TABLES["users"].split())
        with pytest.raises(ValueError):
            export(snapshot, target)
        db.execute("INSERT INTO active_storage_blobs VALUES (1)")
        db.commit()
        with pytest.raises(ValueError):
            sqlite_snapshot(source)


def test_postgres_reads_one_local_snapshot(monkeypatch, tmp_path):
    def run(args, **options):
        assert args[0] == "psql"
        assert str(tmp_path) in args
        sql = options["input"]
        assert "REPEATABLE READ READ ONLY" in sql
        assert "SELECT *" not in sql and "ROLLBACK" in sql
        assert "public.users" in sql
        return subprocess.CompletedProcess(args, 0, stdout="0\n0\n" + "[]\n" * len(TABLES))
    monkeypatch.setattr(subprocess, "run", run)
    assert set(postgres_snapshot("local_copy", tmp_path)) == TABLES.keys()
    with pytest.raises(ValueError):
        postgres_snapshot("local_copy", type(tmp_path)("relative"))
