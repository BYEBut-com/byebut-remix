import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import github_harvest


class RepoDigestTests(unittest.TestCase):
    def setUp(self):
        self.item = {
            "full_name": "owner/project",
            "html_url": "https://github.com/owner/project",
            "description": "Untrusted prose that must not enter the learning corpus.",
            "stargazers_count": 42,
            "language": "Rust",
            "license": {"spdx_id": "MIT"},
            "topics": ["agents", "research"],
            "pushed_at": "2026-12-19T10:00:00Z",
            "open_issues_count": 3,
        }

    def test_candidate_contains_provenance_and_metadata_but_no_source_prose(self):
        candidate = github_harvest.repo_digest(
            self.item,
            "agents:prediction",
            "2026-12-20T12:00:00+00:00",
        )
        serialized = json.dumps(candidate)

        self.assertEqual(candidate["source"]["license_spdx"], "MIT")
        self.assertEqual(candidate["source"]["license_status"], "identified")
        self.assertEqual(candidate["observation"]["stars"], 42)
        self.assertNotIn("description", serialized)
        self.assertNotIn("readme_excerpt", serialized)
        self.assertNotIn(self.item["description"], serialized)
        self.assertEqual(
            candidate["candidate_id"],
            github_harvest.repo_digest(
                self.item,
                "agents:prediction",
                "2026-12-21T12:00:00+00:00",
            )["candidate_id"],
        )

    def test_unknown_license_is_explicit(self):
        item = {**self.item, "license": None}
        candidate = github_harvest.repo_digest(item, "agents:prediction", "now")

        self.assertIsNone(candidate["source"]["license_spdx"])
        self.assertEqual(candidate["source"]["license_status"], "unknown")

    def test_rejects_non_github_repository_url(self):
        item = {**self.item, "html_url": "https://example.com/owner/project"}

        with self.assertRaises(ValueError):
            github_harvest.repo_digest(item, "agents:prediction", "now")


class CandidateStagingTests(unittest.TestCase):
    def test_append_candidates_deduplicates_by_stable_id(self):
        candidate = github_harvest.repo_digest(
            {
                "full_name": "owner/project",
                "html_url": "https://github.com/owner/project",
                "license": {"spdx_id": "MIT"},
            },
            "agents:prediction",
            "now",
        )
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "candidates.jsonl"

            first = github_harvest.append_candidates([candidate], path)
            second = github_harvest.append_candidates([candidate], path)
            records = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]

        self.assertEqual(first, (1, 0))
        self.assertEqual(second, (0, 1))
        self.assertEqual(len(records), 1)

    def test_dry_run_does_not_write_candidates_or_reports(self):
        response = {
            "items": [{
                "full_name": "owner/project",
                "html_url": "https://github.com/owner/project",
                "stargazers_count": 1,
                "license": {"spdx_id": "MIT"},
            }],
            "total_count": 1,
        }
        with tempfile.TemporaryDirectory() as temp_dir:
            candidate_path = Path(temp_dir) / "candidates.jsonl"
            report_dir = Path(temp_dir) / "reports"
            with (
                patch.object(github_harvest, "CANDIDATE_FILE", candidate_path),
                patch.object(github_harvest, "OUT_DIR", report_dir),
                patch.object(github_harvest, "gh_json", return_value=response),
                patch.object(github_harvest.time, "sleep"),
            ):
                result = github_harvest.main(["--dry-run", "--domains", "agents:prediction"])

            self.assertEqual(result, 0)
            self.assertFalse(candidate_path.exists())
            self.assertFalse(report_dir.exists())


if __name__ == "__main__":
    unittest.main()
