import contextlib
import io
import json
import os
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from tools import slack_notify

WEBHOOK = "https://hooks.slack.com/services/TEXAMPLE/BEXAMPLE/dummy-token"
MEMBER = "U012ABCDEF"
SCRIPT = Path(slack_notify.__file__).resolve()


class SlackNotificationTests(unittest.TestCase):
    def test_rejects_other_destinations_and_invalid_member_ids(self):
        for url in (
            WEBHOOK.replace("https:", "http:"),
            WEBHOOK.replace("hooks.slack.com", "hooks.slack.com.example.com"),
            WEBHOOK.replace("hooks.slack.com", "user@hooks.slack.com"),
            WEBHOOK.replace("hooks.slack.com", "hooks.slack.com:443"),
            WEBHOOK + "?query=true",
            WEBHOOK + "#fragment",
            WEBHOOK + "/",
        ):
            with (
                self.subTest(url=url),
                self.assertRaises(slack_notify.NotificationError),
            ):
                slack_notify.validate_settings(url, MEMBER)
        for member in (f"{MEMBER} U00000000", "someone", "<!channel>", "S012ABCDEF"):
            with (
                self.subTest(member=member),
                self.assertRaises(slack_notify.NotificationError),
            ):
                slack_notify.validate_settings(WEBHOOK, member)

    def test_notification_contains_only_the_configured_mention(self):
        self.assertEqual(
            slack_notify.message_text(
                "proj<&>", "設計", "doing", "予定 <!channel>", MEMBER
            ),
            f"[proj&lt;&amp;&gt;] 設計 doing\n予定 &lt;!channel&gt;\n<@{MEMBER}>",
        )

    def test_posts_json_to_slack_and_requires_an_ok_response(self):
        settings = slack_notify.validate_settings(WEBHOOK, MEMBER)
        with patch.object(slack_notify.http.client, "HTTPSConnection") as https:
            connection = https.return_value
            response = connection.getresponse.return_value
            response.status = 200
            response.read.return_value = b"ok"
            slack_notify.post_message(settings, "通知内容")
            https.assert_called_once_with("hooks.slack.com", timeout=5)
            args, options = connection.request.call_args
            self.assertEqual(args, ("POST", "/services/TEXAMPLE/BEXAMPLE/dummy-token"))
            self.assertEqual(json.loads(options["body"]), {"text": "通知内容"})
            self.assertEqual(
                options["headers"]["Content-Type"], "application/json; charset=utf-8"
            )
            connection.close.assert_called_once()

        for status, body in ((302, b""), (403, WEBHOOK.encode()), (200, b"bad")):
            with (
                self.subTest(status=status, body=body),
                patch.object(slack_notify.http.client, "HTTPSConnection") as https,
                self.assertRaises(slack_notify.NotificationError) as error,
            ):
                connection = https.return_value
                response = connection.getresponse.return_value
                response.status = status
                response.read.return_value = body
                slack_notify.post_message(settings, "通知内容")
            self.assertEqual(connection.request.call_count, 1)
            self.assertNotIn(WEBHOOK, str(error.exception))

    def test_timeout_returns_a_safe_error_without_retry(self):
        summary = io.StringIO("検証結果")
        errors = io.StringIO()
        with (
            patch.object(sys, "stdin", summary),
            contextlib.redirect_stderr(errors),
            patch.object(
                slack_notify.subprocess,
                "run",
                side_effect=subprocess.TimeoutExpired(WEBHOOK, 5),
            ) as run,
        ):
            self.assertEqual(slack_notify.main(["notify", "テスト", "done"]), 1)
            self.assertEqual(run.call_count, 1)
            self.assertEqual(run.call_args.kwargs["timeout"], 5)
        self.assertIn("時間切れ", errors.getvalue())
        self.assertNotIn(WEBHOOK, errors.getvalue())


class RepositoryTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.primary = Path(temporary.name) / "primary"
        self.worktree = Path(temporary.name) / "feature-branch"
        self.primary.mkdir()
        self.git("init", "-q")
        self.git(
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.invalid",
            "commit",
            "--allow-empty",
            "-qm",
            "Initial commit",
        )
        self.git("worktree", "add", "-q", "--detach", str(self.worktree))
        cwd = Path.cwd()
        self.addCleanup(os.chdir, cwd)
        os.chdir(self.primary)

    def git(self, *args):
        # Only test-controlled Git commands run in the temporary repository.
        result = subprocess.run(  # noqa: S603
            ["git", "-C", str(self.primary), *args],  # noqa: S607
            check=True,
            capture_output=True,
            text=True,
        )
        return result.stdout.strip()

    def configure(self, inputs):
        output = io.StringIO()
        with (
            patch.object(sys.stdin, "isatty", return_value=True),
            patch.object(slack_notify.getpass, "getpass", side_effect=inputs),
            contextlib.redirect_stdout(output),
            contextlib.redirect_stderr(output),
        ):
            status = slack_notify.main(["configure"])
        self.assertNotIn(WEBHOOK, output.getvalue())
        self.assertNotIn(MEMBER, output.getvalue())
        return status

    def test_unset_and_incomplete_settings_skip_the_network(self):
        config = slack_notify.config_path()
        with patch.object(slack_notify, "post_message") as post:
            slack_notify.notify("実装", "doing", "作業予定")
            config.write_text(json.dumps({"webhook_url": WEBHOOK}), encoding="utf-8")
            slack_notify.notify("実装", "done", "作業結果")
            post.assert_not_called()
        result = subprocess.run(  # noqa: S603 - fixed test command
            [sys.executable, str(SCRIPT), "notify", "実装", "doing"],
            input="作業予定\n",
            text=True,
            capture_output=True,
        )
        self.assertEqual((result.returncode, result.stdout, result.stderr), (0, "", ""))

    def test_settings_are_shared_by_worktrees_and_excluded_from_git(self):
        config = slack_notify.config_path()
        self.assertEqual(self.configure([WEBHOOK, MEMBER]), 0)
        self.assertEqual(stat.S_IMODE(config.stat().st_mode), 0o600)
        self.assertEqual(self.git("status", "--porcelain", "--untracked-files=all"), "")
        self.assertEqual(self.git("ls-files"), "")
        os.chdir(self.worktree)
        self.assertEqual(slack_notify.config_path(), config)
        settings = slack_notify.load_settings(config)
        self.assertIsNotNone(settings)
        assert settings is not None
        self.assertEqual(
            (settings.webhook_url, settings.mention_user_id), (WEBHOOK, MEMBER)
        )

        clone = self.primary.parent / "another-clone"
        self.git("clone", "-q", str(self.primary), str(clone))
        os.chdir(clone)
        self.assertIsNone(slack_notify.load_settings(slack_notify.config_path()))

    def test_unsuccessful_reconfiguration_preserves_existing_values(self):
        self.assertEqual(self.configure([WEBHOOK, MEMBER]), 0)
        config = slack_notify.config_path()
        before = config.read_bytes()
        self.assertEqual(self.configure([WEBHOOK, "invalid"]), 1)
        self.assertEqual(self.configure([WEBHOOK, KeyboardInterrupt()]), 1)
        with patch.object(Path, "replace", side_effect=PermissionError):
            self.assertEqual(self.configure([WEBHOOK, "U012XYZAB"]), 1)
        self.assertEqual(config.read_bytes(), before)
        self.assertFalse(list(config.parent.glob("tmp*")))

    def test_corrupt_settings_are_reported_without_exposing_values(self):
        config = slack_notify.config_path()
        config.write_text(f'{{"webhook_url":"{WEBHOOK}"', encoding="utf-8")
        result = subprocess.run(  # noqa: S603 - fixed test command
            [sys.executable, str(SCRIPT), "notify", "テスト", "done"],
            input="検証完了\n",
            text=True,
            capture_output=True,
        )
        self.assertEqual(result.returncode, 1)
        self.assertIn("設定を読み取れません", result.stderr)
        self.assertNotIn(WEBHOOK, result.stderr)

    def test_repo_name_uses_origin_or_the_primary_worktree(self):
        os.chdir(self.worktree)
        self.assertEqual(slack_notify.project_name(), "primary")
        self.git("remote", "add", "origin", "git@example.invalid:team/project.git")
        self.assertEqual(slack_notify.project_name(), "project")
        self.git(
            "remote", "set-url", "origin", "https://example.invalid/team/project.git/"
        )
        self.assertEqual(slack_notify.project_name(), "project")

    def test_both_phase_states_use_the_saved_settings_and_message(self):
        self.assertEqual(self.configure([WEBHOOK, MEMBER]), 0)
        self.git("remote", "add", "origin", "https://example.invalid/team/project.git")
        os.chdir(self.worktree)
        with (
            patch.object(slack_notify, "post_message") as post,
            contextlib.redirect_stdout(io.StringIO()),
        ):
            for phase in slack_notify.PHASES:
                for state, summary in (("doing", "作業予定"), ("done", "作業結果")):
                    with patch.object(sys, "stdin", io.StringIO(summary)):
                        self.assertEqual(
                            slack_notify.main(["_notify", phase, state]), 0
                        )
                    settings, text = post.call_args.args
                    self.assertEqual(settings.webhook_url, WEBHOOK)
                    self.assertEqual(
                        text, f"[project] {phase} {state}\n{summary}\n<@{MEMBER}>"
                    )
            self.assertEqual(post.call_count, 12)

    def test_setup_starts_a_separate_terminal_without_settings_arguments(self):
        with (
            patch.object(
                slack_notify, "config_path", return_value=self.primary / ".git"
            ),
            patch.object(slack_notify.shutil, "which", return_value="/test/terminal"),
            patch.object(slack_notify.subprocess, "Popen") as popen,
            contextlib.redirect_stdout(io.StringIO()) as output,
        ):
            popen.return_value.wait.side_effect = subprocess.TimeoutExpired(
                "terminal", 0.5
            )
            self.assertEqual(slack_notify.main(["setup"]), 0)
        args, options = popen.call_args
        self.assertEqual(
            args[0],
            [
                "/test/terminal",
                "-e",
                sys.executable,
                str(SCRIPT),
                "configure",
                "--keep-open",
            ],
        )
        self.assertTrue(options["start_new_session"])
        self.assertIn("端末を起動しました", output.getvalue())
        self.assertNotIn("保存しました", output.getvalue())
