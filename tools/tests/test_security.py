import contextlib
import io
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from tools import security


class SecurityChecks(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(tmp.name)
        self.output = io.StringIO()
        redirect = contextlib.redirect_stdout(self.output)
        redirect.__enter__()
        self.addCleanup(redirect.__exit__, None, None, None)

    def test_only_container_high_is_advisory(self):
        item = {
            "Severity": "HIGH",
            "VulnerabilityID": "test-id",
            "PkgName": "sample",
            "InstalledVersion": "1",
        }
        report = {
            "Results": [
                {"Type": "uv", "Class": "os-pkgs", "Vulnerabilities": [item]},
                {"Type": "npm"},
            ]
        }
        self.assertFalse(security.check_results(report, "deps"))
        self.assertTrue(security.check_results(report, "container"))
        self.assertIn("WARN HIGH test-id", self.output.getvalue())
        item["Severity"] = "CRITICAL"
        self.assertFalse(security.check_results(report, "container"))

    def test_config_finding_blocks(self):
        issue = {"ID": "DS-0002", "Severity": "HIGH", "Title": "test"}
        result = {
            "Type": "dockerfile",
            "Target": "Dockerfile",
            "Misconfigurations": [issue],
        }
        self.assertFalse(security.check_results({"Results": [result]}, "config"))

    def test_no_or_partial_scan_cannot_pass(self):
        for check in ("container", "deps", "config"):
            with self.subTest(check=check), self.assertRaises(ValueError):
                security.check_results({"Results": [{"Type": "uv"}]}, check)

    def test_working_files_skip_deletions_symlinks_and_ignored_files(self):
        Path("new file").write_text("current")
        Path(".env").write_text("private")
        Path("link").symlink_to(".env")
        with patch.object(
            security, "run", return_value=b"new file\0deleted\0link\0"
        ) as run:
            security.working_files(Path("snapshot"))
        run.assert_called_once_with(
            "git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"
        )
        self.assertEqual(list(Path("snapshot").iterdir()), [Path("snapshot/new file")])

    def test_secret_failure_prints_location_only(self):
        leak = {"RuleID": "test", "File": "a.txt", "StartLine": 5, "Secret": "private"}
        failure = subprocess.CalledProcessError(
            10, "docker", output=json.dumps([leak]).encode()
        )
        with patch.object(security, "run", side_effect=[b"", b"", b"", failure]) as run:
            with self.assertRaises(subprocess.CalledProcessError):
                security.secrets(Path.cwd())
        self.assertIn("--redact=100", run.call_args.args)
        self.assertEqual(self.output.getvalue(), "FAIL files test a.txt 5\n")

    def test_scanner_execution_failure_is_not_a_clean_scan(self):
        with (
            patch("sys.argv", ["security.py", "container"]),
            patch.object(security, "run", side_effect=FileNotFoundError("docker")),
            contextlib.redirect_stderr(io.StringIO()),
        ):
            self.assertNotEqual(security.main(), 0)

    def test_sbom_must_cover_both_lockfiles(self):
        for lock in security.LOCKS:
            lock.parent.mkdir(parents=True)
            lock.touch()
        with patch.object(
            security, "run", return_value=b'{"components":[{"name":"uv.lock"}]}'
        ):
            with self.assertRaises(ValueError):
                security.trivy(Path.cwd(), "sbom")
        self.assertFalse(security.SBOM.exists())
