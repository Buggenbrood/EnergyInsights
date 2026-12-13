"""Hostseitige Aktualisierung aus stabilen GitHub Releases."""
import argparse
import fcntl
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.error import HTTPError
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
    if not re.fullmatch(r"v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", value):
        raise ValueError(f"Keine stabile Versionsnummer: {value}")
    return tuple(map(int, value.lstrip("v").split(".")))


def latest(repo, current):
    try:
        release = api(repo, "releases/latest")
    except HTTPError as error:
        if error.code != 404:
            raise
        api(repo, "")  # Unbekannte Repositories nicht als aktuell melden.
        return None
    if release["draft"] or release["prerelease"]:
        raise ValueError("Kein stabiles Release")
    tag = release["tag_name"]
    return tag if version(tag) > version(current) else None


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
    build = f"energymonitor-local:{number}-{target[:12]}"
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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Nur Version prüfen")
    args = parser.parse_args()
    os.chdir(ROOT)
    current = json.loads(Path("package.json").read_text())["version"]
    repo = os.environ.get("REPOSITORY", DEFAULT)
    if not re.fullmatch(r"[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+", repo):
        raise ValueError("Repository ungültig")
    tag = latest(repo, current)
    if not tag:
        print(f"Installiert: {current}. Kein neueres stabiles GitHub Release verfügbar.")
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
        target = api(repo, f"commits/{tag}")["sha"]
        if not re.fullmatch("[a-f0-9]{40}", target):
            raise ValueError("Commit ungültig")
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
