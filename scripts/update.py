"""Hostseitige Aktualisierung aus GitHub Releases."""
import argparse
import fcntl
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
WAIT = ["up", "-d", "--no-build", "--wait", "--wait-timeout", "180"]
DEFAULT = "Buggenbrood/EnergyInsights"


def run(*args, capture=False, **kwargs):
    result = subprocess.run(args, check=True, text=True,
                            stdout=subprocess.PIPE if capture else None, **kwargs)
    return result.stdout.strip() if capture else None


def read(*args):
    return run(*args, capture=True)


def api(repo, path):
    req = Request(f"https://api.github.com/repos/{repo}" + ("/" + path if path else ""),
                  headers={"User-Agent": "EnergyMonitor-Update"})
    with urlopen(req, timeout=20) as response:
        return json.load(response)


def version(value):
    """SemVer-Sortierschlüssel ohne Build-Metadaten."""
    match = re.fullmatch(
        r"v?(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)"
        r"(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?"
        r"(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?", value)
    if not match:
        raise ValueError(f"Ungültige Versionsnummer: {value}")
    major, minor, patch, suffix = match.groups()
    parts = []
    if suffix:
        for part in suffix.split("."):
            if part.isdigit():
                if len(part) > 1 and part.startswith("0"):
                    raise ValueError(f"Führende Null in Vorabversion: {value}")
                parts.append((0, int(part)))
            else:
                parts.append((1, part))
    return int(major), int(minor), int(patch), suffix is None, tuple(parts)


def latest(repo, current, prerelease=False):
    best = version(current)
    selected = None
    page = 1
    while True:
        releases = api(repo, f"releases?per_page=100&page={page}")
        if not isinstance(releases, list):
            raise ValueError("Ungültige GitHub-Antwort")
        for release in releases:
            if release["draft"] or (release["prerelease"] and not prerelease):
                continue
            tag = release["tag_name"]
            try:
                candidate = version(tag)
            except ValueError:
                continue
            if not prerelease and not candidate[3]:
                continue
            if candidate > best:
                best, selected = candidate, tag
        if len(releases) < 100:
            return selected
        page += 1


def release_commit(repo, tag):
    target = api(repo, f"commits/{tag}")["sha"]
    if not re.fullmatch("[a-f0-9]{40}", target):
        raise ValueError("Commit ungültig")
    return target


def included(target):
    # Nur lokale Objekte prüfen. --check verändert das Repository nicht.
    return subprocess.run(
        ["git", "merge-base", "--is-ancestor", target, "HEAD"],
        stderr=subprocess.DEVNULL,
    ).returncode == 0


def docker_cmd():
    if subprocess.run(["docker", "info"], stdout=subprocess.DEVNULL,
                      stderr=subprocess.DEVNULL).returncode:
        run("sudo", "docker", "info", stdout=subprocess.DEVNULL)
        return ["sudo", "docker"]
    return ["docker"]


def deploy(docker, stage, target, number):
    compose = docker + ["compose"]
    config = json.loads(read(*compose, "config", "--format", "json"))
    project = config["name"]
    cid = read(*compose, "ps", "-q", "app")
    if not cid:
        raise ValueError("Die bestehende Anwendung muss laufen.")
    info = json.loads(read(*docker, "inspect", cid))[0]
    old = info["Image"]
    volumes = [m["Name"] for m in info["Mounts"]
               if m["Destination"] == "/app/data" and m["Type"] == "volume"]
    if len(volumes) != 1 or info["State"]["Health"]["Status"] != "healthy":
        raise ValueError("Gesunde Installation mit einem Datenvolume erforderlich.")
    volume = volumes[0]
    if config["volumes"]["localdata"]["name"] != volume:
        raise ValueError("Falsches Datenvolume")
    candidate = compose + ["-p", project, "--project-directory", str(ROOT),
                           "-f", str(stage / "docker-compose.yml")]
    new = json.loads(read(*candidate, "config", "--format", "json"))
    image = new["services"]["app"]["image"]
    if (new["volumes"]["localdata"]["name"] != volume or
            not any(v.get("source") == "localdata" and v["target"] == "/app/data"
                    for v in new["services"]["app"]["volumes"])):
        raise ValueError("Release ändert Datenpfad oder Volume.")
    prior = config["services"]["app"]["image"]
    image_version = number.replace("+", "_")[:110]
    build = f"energymonitor-local:{image_version}-{target[:12]}"
    run(*docker, "build", "-t", build, str(stage))
    run(*docker, "tag", old, "energymonitor-local:rollback-" + old.split(":")[-1][:12])
    storage = docker + ["run", "--rm", "-i", "--network=none", "--cap-drop=ALL",
                        "-v", volume + ":/app/data", old, "node", "--input-type=module", "-"]
    script = (ROOT / "scripts/storage.mjs").read_text()
    backup = None
    try:
        run(*compose, "stop", "app")
        saved = run(*storage, "backup", input=script, capture=True)
        if not re.fullmatch(r"Sicherung \d{13}-[a-f0-9]{8}", saved):
            raise ValueError("Sicherung nicht bestätigt")
        backup = saved.split()[1]
        print(saved, flush=True)
        run(*docker, "tag", build, image)
        run(*candidate, *WAIT)
        run("git", "merge", "--ff-only", target)
    except (Exception, KeyboardInterrupt):
        print("Update fehlgeschlagen. Vorherigen Stand wiederherstellen.", file=sys.stderr)
        if backup:
            run(*candidate, "stop", "app")
            run(*storage, "rollback", backup, input=script)
        run(*docker, "tag", old, prior)
        run(*compose, *WAIT)
        print("Vorherige Version wieder aktiv.", file=sys.stderr)
        raise


def main():
    parser = argparse.ArgumentParser(prog="./scripts/update.sh", description=__doc__, allow_abbrev=False)
    parser.add_argument("--check", action="store_true", help="Nur Version prüfen")
    parser.add_argument("--prerelease", "--alpha", action="store_true",
                        help="Auch Vorabversionen wie Alpha, Beta und RC berücksichtigen")
    args = parser.parse_args()
    os.chdir(ROOT)
    current = json.loads(Path("package.json").read_text())["version"]
    repo = os.environ.get("REPOSITORY", DEFAULT)
    if not re.fullmatch(r"[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+", repo):
        raise ValueError("Repository ungültig")
    if args.prerelease:
        print("Achtung: Vorabversionen sind zugelassen und können instabil sein.")
    tag = latest(repo, current, args.prerelease)
    if not tag:
        print(f"Installiert: {current}. Kein neueres passendes GitHub Release verfügbar.")
        return
    target = release_commit(repo, tag)
    if included(target):
        print(f"Der Git-Stand enthält {tag} bereits. Kein Update erforderlich.")
        return
    print(f"Update verfügbar: {current} → {tag}", flush=True)
    if args.check:
        return
    if (read("git", "rev-parse", "--show-toplevel") != str(ROOT)
            or not read("git", "branch", "--show-current")
            or read("git", "status", "--porcelain")):
        raise ValueError("Sauberer Git-Klon auf einem lokalen Branch erforderlich.")
    with open(read("git", "rev-parse", "--git-path", "energy-update.lock"), "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        run("git", "fetch", "--no-tags", f"https://github.com/{repo}.git", "refs/tags/" + tag)
        if read("git", "rev-parse", "FETCH_HEAD^{commit}") != target:
            raise ValueError("Release und Tag stimmen nicht überein")
        run("git", "merge-base", "--is-ancestor", "HEAD", target)
        with tempfile.TemporaryDirectory() as temp:
            stage = Path(temp) / "release"
            run("git", "worktree", "add", "--detach", str(stage), target)
            try:
                number = json.loads((stage / "package.json").read_text())["version"]
                if number != tag.lstrip("v"):
                    raise ValueError("Paketversion stimmt nicht mit Release überein")
                deploy(docker_cmd(), stage, target, number)
            finally:
                run("git", "worktree", "remove", str(stage))
    print("Aktualisiert auf", tag)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        sys.exit(f"Update abgebrochen: {error}")
