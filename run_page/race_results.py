"""Migrate the original race list once, then export it from SQLite for Vite."""

import argparse
import json
import sqlite3
import unicodedata
from collections import defaultdict
from contextlib import closing
from pathlib import Path
from tempfile import NamedTemporaryFile

ROOT = Path(__file__).resolve().parents[1]
DATABASE = ROOT / "run_page" / "data.db"
OUTPUT = ROOT / "src" / "static" / "race-results.json"
MEDIA = ("photo", "certificate", "medal")

RACE_SCHEMA = (
    """
    CREATE TABLE IF NOT EXISTS race_results (
        run_id INTEGER PRIMARY KEY REFERENCES activities(run_id)
            ON UPDATE CASCADE ON DELETE RESTRICT,
        race_date TEXT NOT NULL,
        name TEXT NOT NULL,
        level TEXT NOT NULL DEFAULT '',
        event TEXT NOT NULL,
        bib TEXT NOT NULL DEFAULT '',
        net_time TEXT NOT NULL CHECK (net_time GLOB '[0-9][0-9]:[0-5][0-9]:[0-5][0-9]'),
        is_pb INTEGER NOT NULL DEFAULT 0 CHECK (is_pb IN (0, 1)),
        gun_time TEXT NOT NULL DEFAULT '',
        rank TEXT NOT NULL DEFAULT '',
        details_json TEXT NOT NULL DEFAULT '[]',
        photo TEXT NOT NULL DEFAULT '',
        certificate TEXT NOT NULL DEFAULT '',
        medal TEXT NOT NULL DEFAULT ''
    ) WITHOUT ROWID
    """,
    """
    CREATE TABLE IF NOT EXISTS race_splits (
        run_id INTEGER NOT NULL REFERENCES race_results(run_id)
            ON UPDATE CASCADE ON DELETE CASCADE,
        split_index INTEGER NOT NULL CHECK (split_index > 0),
        label TEXT NOT NULL,
        split_time TEXT NOT NULL CHECK (split_time GLOB '[0-9][0-9]:[0-5][0-9]:[0-5][0-9]'),
        PRIMARY KEY (run_id, split_index)
    ) WITHOUT ROWID
    """,
)


def resolve_run_id(db, race):
    """Only the initial import of pre-ID rows needs name matching."""
    if "run_id" in race:
        return race["run_id"]

    def normalize(name):
        return "".join(
            c for c in unicodedata.normalize("NFKC", name).lower() if c.isalnum()
        )

    expected = normalize(race["date"][:4] + race["name"])
    candidates = db.execute(
        """SELECT run_id, name FROM activities
           WHERE type = 'Run' AND substr(start_date_local, 1, 10) = ?
           ORDER BY distance DESC, run_id""",
        (race["date"],),
    )
    for run_id, name in candidates:
        if normalize(name or "") == expected:
            return run_id
    raise ValueError(f"No matching run for {race['date']} {race['name']}")


def read_results(db):
    for table in ("race_results", "race_splits"):
        if db.execute(f"PRAGMA foreign_key_check({table})").fetchone():
            raise ValueError(f"Broken run_id reference in {table}")

    splits = defaultdict(list)
    for run_id, label, time in db.execute(
        "SELECT run_id, label, split_time FROM race_splits ORDER BY run_id, split_index"
    ):
        splits[run_id].append([label, time])

    results = []
    cursor = db.cursor()
    cursor.row_factory = sqlite3.Row
    for row in cursor.execute("""SELECT r.*, a.type AS activity_type
           FROM race_results r JOIN activities a ON a.run_id = r.run_id
           ORDER BY r.race_date, r.run_id"""):
        if row["activity_type"] != "Run":
            raise ValueError(f"Activity {row['run_id']} is not a run")
        hours, minutes, seconds = map(int, row["net_time"].split(":"))
        results.append(
            {
                "run_id": row["run_id"],
                "date": row["race_date"],
                "name": row["name"],
                "level": row["level"],
                "event": row["event"],
                "bib": row["bib"],
                "net": row["net_time"] + (" PB" if row["is_pb"] else ""),
                "netSeconds": hours * 3600 + minutes * 60 + seconds,
                "gun": row["gun_time"],
                "rank": row["rank"],
                "splits": splits[row["run_id"]],
                "details": json.loads(row["details_json"]),
                "images": {key: row[key] for key in MEDIA if row[key]},
            }
        )
    return results


def migrate(db, races):
    """Import all rows together and verify a lossless round trip before commit."""
    db.execute("PRAGMA foreign_keys = ON")
    with db:
        db.execute("BEGIN IMMEDIATE")
        for statement in RACE_SCHEMA:
            db.execute(statement)
        if db.execute("SELECT 1 FROM race_results LIMIT 1").fetchone():
            raise ValueError("Race results already exist. Use export instead.")
        expected = []
        for race in races:
            run_id = resolve_run_id(db, race)
            net = race["net"]
            db.execute(
                """INSERT INTO race_results
                   (run_id, race_date, name, level, event, bib, net_time, is_pb,
                    gun_time, rank, details_json, photo, certificate, medal)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    run_id,
                    race["date"],
                    race["name"],
                    race["level"],
                    race["event"],
                    race["bib"],
                    net.split()[0],
                    net.endswith(" PB"),
                    race["gun"],
                    race["rank"],
                    json.dumps(race["details"], ensure_ascii=False),
                    *(race["images"].get(key, "") for key in MEDIA),
                ),
            )
            db.executemany(
                "INSERT INTO race_splits (run_id, split_index, label, split_time) "
                "VALUES (?, ?, ?, ?)",
                [
                    (run_id, index, label, time)
                    for index, (label, time) in enumerate(race["splits"], 1)
                ],
            )
            expected.append(dict(race, run_id=run_id))
        expected.sort(key=lambda race: (race["date"], race["run_id"]))
        if read_results(db) != expected:
            raise ValueError("Race data changed during import")


def export(db, output):
    with db:
        db.execute("BEGIN")
        results = read_results(db)
    if output.exists() and json.loads(output.read_text(encoding="utf-8")) == results:
        return
    with NamedTemporaryFile(
        mode="w", dir=output.parent, encoding="utf-8", delete=False
    ) as tmp:
        json.dump(results, tmp, ensure_ascii=False, indent=2)
        tmp.write("\n")
    Path(tmp.name).replace(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["migrate", "export"])
    parser.add_argument("--db", type=Path, default=DATABASE)
    parser.add_argument("--json", type=Path, default=OUTPUT)
    args = parser.parse_args()
    mode = "rw" if args.action == "migrate" else "ro"
    uri = args.db.resolve().as_uri() + "?mode=" + mode
    with closing(sqlite3.connect(uri, uri=True)) as connection:
        if args.action == "migrate":
            migrate(connection, json.loads(args.json.read_text(encoding="utf-8")))
        export(connection, args.json)
