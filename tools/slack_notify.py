"""Configure and send Slack notifications for the development workflow."""

import argparse
import getpass
import http.client
import json
import re
import shutil
import subprocess
import sys
import tempfile
import warnings
from dataclasses import dataclass
from html import escape
from pathlib import Path
from urllib.parse import urlsplit

CONFIG_FILE = "aidd-slack.json"
WEBHOOK_HOST = "hooks.slack.com"
WEBHOOK_PATH = r"/services/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+"
PHASES = ("要求仕様", "設計", "実装", "テスト", "PR作成", "振り返り")
STATES = ("doing", "done")
TIMEOUT = 5


class NotificationError(Exception):
    """A fixed message safe to show without exposing settings."""


@dataclass(frozen=True, repr=False)
class Settings:
    webhook_url: str
    mention_user_id: str


def validate_settings(webhook_url: object, mention_user_id: object) -> Settings:
    if not isinstance(webhook_url, str) or not re.fullmatch(
        rf"https://{re.escape(WEBHOOK_HOST)}{WEBHOOK_PATH}", webhook_url
    ):
        raise NotificationError("Slack Incoming Webhook URLの形式が無効です。")
    if not isinstance(mention_user_id, str) or not re.fullmatch(
        r"[UW][A-Z0-9]+", mention_user_id
    ):
        raise NotificationError("SlackメンバーIDを1件指定してください。")
    return Settings(webhook_url, mention_user_id)


def git(*args: str) -> str | None:
    executable = shutil.which("git")
    if not executable:
        return None
    # Only fixed Git queries are passed by the callers below.
    result = subprocess.run(  # noqa: S603
        [executable, *args],
        capture_output=True,
        text=True,
        errors="replace",
        timeout=TIMEOUT,
    )
    return result.stdout.rstrip("\n") if result.returncode == 0 else None


def config_path() -> Path:
    git_dir = git("rev-parse", "--path-format=absolute", "--git-common-dir")
    if not git_dir:
        raise NotificationError("Gitリポジトリのルートで実行してください。")
    return Path(git_dir) / CONFIG_FILE


def load_settings(path: Path) -> Settings | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, UnicodeError, ValueError):
        raise NotificationError("Slack通知設定を読み取れません。") from None
    if not isinstance(data, dict):
        raise NotificationError("Slack通知設定の形式が無効です。")
    webhook_url = data.get("webhook_url")
    mention_user_id = data.get("mention_user_id")
    if webhook_url in (None, "") or mention_user_id in (None, ""):
        return None
    return validate_settings(webhook_url, mention_user_id)


def save_settings(path: Path, settings: Settings) -> None:
    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", dir=path.parent, delete=False
        ) as temporary:
            temporary_path = Path(temporary.name)
            json.dump(
                {
                    "webhook_url": settings.webhook_url,
                    "mention_user_id": settings.mention_user_id,
                },
                temporary,
            )
        temporary_path.replace(path)
    except OSError:
        raise NotificationError("Slack通知設定を保存できません。") from None
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def read_hidden(prompt: str) -> str:
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            return getpass.getpass(prompt).strip()
        except getpass.GetPassWarning:
            raise NotificationError("端末で非表示入力を利用できません。") from None


def configure() -> None:
    path = config_path()
    if not sys.stdin.isatty():
        raise NotificationError("設定は利用者の対話端末で実行してください。")
    try:
        webhook_url = read_hidden("Slack Incoming Webhook URL: ")
        member_id = read_hidden("SlackメンバーID（1件）: ")
    except (KeyboardInterrupt, EOFError):
        raise NotificationError("Slack通知の設定を中止しました。") from None
    save_settings(path, validate_settings(webhook_url, member_id))
    print("Slack通知の設定を保存しました。")


def terminal_options(executable: str) -> list[str]:
    if Path(executable).resolve().name != "zutty":
        return []
    # Zutty's default bitmap fonts may be absent. Use installed alternatives
    # for this window so the Japanese prompts remain readable.
    options = []
    if Path("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf").is_file():
        options.extend(["-font", "DejaVuSansMono"])
    if Path("/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf").is_file():
        options.extend(["-dwfont", "ipag"])
    return options


def launch_setup() -> None:
    config_path()
    executable = shutil.which("x-terminal-emulator")
    if not executable:
        raise NotificationError("設定用の端末を起動できません。")
    try:
        # The executable is resolved above and the arguments are fixed.
        terminal = subprocess.Popen(  # noqa: S603
            [
                executable,
                *terminal_options(executable),
                "-e",
                sys.executable,
                str(Path(__file__).resolve()),
                "configure",
                "--keep-open",
            ],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        try:
            exit_code = terminal.wait(timeout=0.5)
        except subprocess.TimeoutExpired:
            exit_code = 0
        if exit_code != 0:
            raise NotificationError("設定用の端末を起動できません。")
    except OSError:
        raise NotificationError("設定用の端末を起動できません。") from None
    print("設定用の端末を起動しました。開いた端末で設定を入力してください。")


def project_name() -> str:
    origin = git("config", "--get", "remote.origin.url")
    if origin:
        try:
            path = (
                urlsplit(origin).path
                if "://" in origin
                else re.sub(r"^[^/]+:", "", origin, count=1)
            )
        except ValueError:
            path = ""
        name = path.rstrip("/").rsplit("/", 1)[-1].removesuffix(".git")
        if name and name.isprintable():
            return name

    worktrees = git("worktree", "list", "--porcelain", "-z")
    if worktrees and worktrees.startswith("worktree "):
        name = Path(worktrees.split("\0", 1)[0].removeprefix("worktree ")).name
        if name and name.isprintable():
            return name
    raise NotificationError("通知に使うGitリポジトリ名を特定できません。")


def message_text(
    name: str, phase: str, state: str, summary: str, member_id: str
) -> str:
    heading = escape(f"[{name}] {phase} {state}", quote=False)
    return f"{heading}\n{escape(summary, quote=False)}\n<@{member_id}>"


def post_message(settings: Settings, text: str) -> None:
    # HTTPSConnection verifies TLS by default and does not follow redirects.
    connection = http.client.HTTPSConnection(WEBHOOK_HOST, timeout=TIMEOUT)
    try:
        connection.request(
            "POST",
            urlsplit(settings.webhook_url).path,
            body=json.dumps({"text": text}).encode("utf-8"),
            headers={"Content-Type": "application/json; charset=utf-8"},
        )
        response = connection.getresponse()
        if response.status != 200 or response.read(3) != b"ok":
            raise NotificationError(
                f"Slackが投稿を受理しませんでした（HTTP {response.status}）。"
            )
    except (http.client.HTTPException, OSError):
        raise NotificationError("Slackとの通信に失敗しました。") from None
    finally:
        connection.close()


def notify(phase: str, state: str, summary: str) -> None:
    settings = load_settings(config_path())
    if settings is None:
        return
    post_message(
        settings,
        message_text(project_name(), phase, state, summary, settings.mention_user_id),
    )
    print("Slackに工程通知を送信しました。")


def run_notification(phase: str, state: str) -> int:
    if sys.stdin.isatty():
        raise NotificationError("工程サマリを標準入力に1行で渡してください。")
    # Bound the complete attempt, including DNS and response reads.
    try:
        # The child runs this script with argparse-validated choices.
        return subprocess.run(  # noqa: S603
            [sys.executable, str(Path(__file__).resolve()), "_notify", phase, state],
            input=sys.stdin.read(),
            text=True,
            encoding="utf-8",
            timeout=TIMEOUT,
        ).returncode
    except subprocess.TimeoutExpired:
        raise NotificationError("Slack通知が時間切れになりました。") from None


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("setup", help="open an input terminal")
    configure_parser = commands.add_parser("configure", help="enter Slack settings")
    configure_parser.add_argument(
        "--keep-open", action="store_true", help=argparse.SUPPRESS
    )
    notify_parser = commands.add_parser("notify", help="notify Slack of a phase event")
    notify_parser.add_argument("phase", choices=PHASES)
    notify_parser.add_argument("state", choices=STATES)

    worker = argv[:1] == ["_notify"]
    args = parser.parse_args(["notify", *argv[1:]] if worker else argv)
    try:
        if worker:
            summary = sys.stdin.read().strip()
            if len(summary.splitlines()) != 1:
                raise NotificationError("工程サマリを標準入力に1行で渡してください。")
            notify(args.phase, args.state, summary)
        elif args.command == "notify":
            return run_notification(args.phase, args.state)
        elif args.command == "configure":
            configure()
        else:
            launch_setup()
    except NotificationError as error:
        print(error, file=sys.stderr)
        return 1
    except (OSError, ValueError, subprocess.SubprocessError):
        print("Slack通知ツールを実行できませんでした。", file=sys.stderr)
        return 1
    finally:
        if args.command == "configure" and args.keep_open and sys.stdin.isatty():
            try:
                read_hidden("Enterで設定用の端末を閉じます。")
            except (EOFError, KeyboardInterrupt, NotificationError):
                pass
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
