"""Run the pinned scanners without exposing the Docker socket or Git credentials."""

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

TRIVY = "aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36"
GITLEAKS = "zricethezav/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f"
LOCKS = (Path("apps/backend/uv.lock"), Path("apps/frontend/package-lock.json"))
SBOM = Path("artifacts/sbom.cdx.json")


def run(*args: str) -> bytes:
    # Internal argument lists only. Never interpret repository content as a command.
    return subprocess.run(args, check=True, stdout=subprocess.PIPE).stdout  # noqa: S603


def working_files(destination: Path) -> None:
    paths = run("git", "ls-files", "-z", "--cached", "--others", "--exclude-standard")
    for name in paths.split(b"\0"):
        if not name:
            continue
        source = Path(os.fsdecode(name))
        if source.resolve() != source.absolute() or not source.is_file():
            continue
        target = destination / source
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)


def secrets(tmp: Path) -> None:
    # A bare copy also works in linked worktrees. Never mount the common Git dir
    # (which may contain the Slack webhook) or the user's untracked .env.
    history = tmp / "history"
    run(
        "git",
        "clone",
        "-q",
        "--bare",
        "--no-local",
        "--single-branch",
        "--no-tags",
        ".",
        str(history),
    )
    files = tmp / "files"
    files.mkdir()
    working_files(files)
    targets = [("dir", files), ("git", history)]
    # The index may contain a secret already removed from the working file.
    if run("git", "diff", "--cached", "--name-only", "-z"):
        index = tmp / "index"
        index.mkdir()
        run("git", "checkout-index", "--all", f"--prefix={index}/")
        targets.append(("dir", index))
    for mode, path in targets:
        try:
            run(
                "docker",
                "run",
                "--rm",
                "--network=none",
                "--user",
                f"{os.getuid()}:{os.getgid()}",
                "-v",
                f"{path}:/scan:ro",
                GITLEAKS,
                mode,
                "--redact=100",
                "--no-banner",
                "--report-format=json",
                "--report-path=-",
                "--exit-code=10",
                "/scan",
            )
        except subprocess.CalledProcessError as error:
            if error.returncode == 10:
                for leak in json.loads(error.stdout):
                    print(
                        "FAIL",
                        path.name,
                        leak["RuleID"],
                        leak["File"],
                        leak["StartLine"],
                    )
            raise


def check_results(report: dict, check: str) -> bool:
    results = report["Results"]
    expected = {
        "deps": {"uv", "npm"},
        "config": {"dockerfile"},
        "container": {"os-pkgs"},
    }
    present = {
        r.get("Class") if check == "container" else r.get("Type") for r in results
    }
    if not expected[check] <= present:
        raise ValueError("Trivy did not scan every expected target")
    failed = False
    warnings = 0
    for result in results:
        for item in result.get("Vulnerabilities", []):
            severity = item["Severity"]
            blocking = severity == "CRITICAL" or check == "deps"
            failed |= blocking
            if not blocking:
                warnings += 1
            print(
                "FAIL" if blocking else "WARN",
                severity,
                item["VulnerabilityID"],
                item["PkgName"],
                item["InstalledVersion"],
                "->",
                item.get("FixedVersion", "-"),
            )
        for issue in result.get("Misconfigurations", []):
            print(
                "FAIL", issue["Severity"], issue["ID"], result["Target"], issue["Title"]
            )
            failed = True
    if warnings:
        print(f"security:{check}: {warnings} HIGH findings require review")
    return not failed


def trivy(tmp: Path, check: str) -> bool:
    source = tmp / "source"
    source.mkdir()
    command = [
        "docker",
        "run",
        "--rm",
        "-v",
        "trpn-trivy-cache:/root/.cache/trivy",
        "-v",
        f"{source}:/scan:ro",
        TRIVY,
        "image" if check == "container" else "fs",
        "--disable-telemetry",
        "--skip-version-check",
        "--offline-scan",
        "--no-progress",
    ]
    if check == "container":
        image = run("docker", "build", "-q", "--target", "runtime", "apps/backend")
        run(
            "docker",
            "image",
            "save",
            "-o",
            str(source / "api.tar"),
            image.decode().strip(),
        )
        command.extend(["--input", "/scan/api.tar"])
    elif check == "config":
        shutil.copyfile("apps/backend/Dockerfile", source / "Dockerfile")
    else:
        for lock in LOCKS:
            shutil.copyfile(lock, source / lock.name)
        command.append("--include-dev-deps")

    if check == "sbom":
        data = run(*command, "--format", "cyclonedx", "/scan")
        components = json.loads(data)["components"]
        if not {p.name for p in LOCKS} <= {c["name"] for c in components}:
            raise ValueError("Incomplete SBOM")
        SBOM.parent.mkdir(exist_ok=True)
        SBOM.write_bytes(data)
        print(SBOM)
        return True

    scanner = "misconfig" if check == "config" else "vuln"
    command.extend(
        ["--scanners", scanner, "--severity", "HIGH,CRITICAL", "--format", "json"]
    )
    if check != "container":
        command.append("/scan")
    return check_results(json.loads(run(*command)), check)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "check", choices=("secret", "deps", "config", "container", "sbom")
    )
    check = parser.parse_args().check
    with tempfile.TemporaryDirectory() as directory:
        try:
            if check == "secret":
                secrets(Path(directory))
            elif not trivy(Path(directory), check):
                return 1
        except (OSError, subprocess.CalledProcessError, ValueError, KeyError) as error:
            print(f"security:{check} failed: {error}", file=sys.stderr)
            return 1
    print(f"security:{check} passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
