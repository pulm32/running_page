import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from run_page.race_results import export, migrate, read_results


class RaceResultsTest(unittest.TestCase):
    def setUp(self):
        db = self.db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.execute("""CREATE TABLE activities (
                run_id INTEGER PRIMARY KEY, type TEXT, start_date_local TEXT,
                name TEXT, distance REAL)""")
        db.executemany(
            "INSERT INTO activities VALUES (?, ?, '2026-12-27 08:00', '2026 Test', ?)",
            [(1, "Run", 500), (2, "Run", 10000), (3, "Walk", 12000)],
        )
        db.commit()
        self.race = {
            "date": "2026-12-27",
            "name": "Test",
            "level": "A1",
            "event": "10km",
            "bib": "005",
            "net": "00:45:10",
            "netSeconds": 2710,
            "gun": "00:45:25",
            "rank": "123",
            "details": [["省份", "上海"]],
            "images": {"photo": "race.webp"},
            "splits": [["5km", "00:22:00"], ["10km", "00:45:10"]],
        }

    def test_legacy_pb_suffix_is_removed(self):
        migrate(self.db, [dict(self.race, net="00:45:10 PB")])
        self.assertEqual(read_results(self.db), [dict(self.race, run_id=2)])
        self.assertEqual(
            self.db.execute("SELECT net_time FROM race_results").fetchone(),
            ("00:45:10",),
        )

    def test_link_survives_rename_and_export(self):
        migrate(self.db, [self.race])
        with self.db:
            self.db.execute("UPDATE activities SET name = 'Renamed'")
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "race-results.json"
            export(self.db, output)
            self.assertEqual(
                json.loads(output.read_text(encoding="utf-8")),
                [dict(self.race, run_id=2)],
            )
        with self.assertRaises(ValueError):
            migrate(self.db, [self.race])
        with self.assertRaises(sqlite3.IntegrityError), self.db:
            self.db.execute("DELETE FROM activities WHERE run_id = 2")
        with self.db:
            self.db.execute("DELETE FROM race_results WHERE run_id = 2")
        self.assertEqual(self.db.execute("SELECT * FROM race_splits").fetchall(), [])
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM activities").fetchone()[0], 3
        )

    def test_invalid_import_rolls_back(self):
        with self.assertRaises(ValueError):
            migrate(self.db, [self.race, dict(self.race, name="Missing")])
        with self.assertRaises(sqlite3.IntegrityError):
            migrate(self.db, [dict(self.race, run_id=999)])
        with self.assertRaises(ValueError):
            migrate(self.db, [dict(self.race, run_id=3)])
        migrate(self.db, [dict(self.race, run_id=1)])
        self.assertEqual(read_results(self.db), [dict(self.race, run_id=1)])
