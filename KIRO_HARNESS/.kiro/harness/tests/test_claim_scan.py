import sys
import tempfile
import unittest
from pathlib import Path

SENSORS = Path(__file__).resolve().parents[1] / "sensors"
sys.path.insert(0, str(SENSORS))

from claim_scan import scan_file, scan_repo


class ClaimScanTests(unittest.TestCase):
    def test_scan_file_finds_case_insensitive_claim(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "copy.md"
            path.write_text("Encryption is E2E.\n", encoding="utf-8")

            hits = scan_file(path)

        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0]["term"], "E2E")
        self.assertEqual(hits[0]["line"], 1)

    def test_scan_file_ignores_unmatched_copy(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "copy.md"
            path.write_text("Digital wellbeing tools.\n", encoding="utf-8")

            self.assertEqual(scan_file(path), [])

    def test_scan_repo_excludes_harness_documentation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "README.md").write_text("E2E claim.\n", encoding="utf-8")
            harness = root / ".kiro" / "docs"
            harness.mkdir(parents=True)
            (harness / "README.md").write_text("E2E example.\n", encoding="utf-8")

            hits = scan_repo(root)

        self.assertEqual(len(hits), 1)
        self.assertEqual(Path(hits[0]["path"]).name, "README.md")
        self.assertNotIn(".kiro", hits[0]["path"].replace("\\", "/"))


if __name__ == "__main__":
    unittest.main()