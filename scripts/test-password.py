"""Check the real interactive reset against a disposable SQLite database."""
import hashlib
import os
from pathlib import Path
import pty
import secrets
import select
import sqlite3
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
command = ["node", str(root / "scripts/reset-password.mjs")]


def reset(directory, first, second, success):
    master, slave = pty.openpty()
    try:
        with subprocess.Popen(command, cwd=directory, stdin=slave, stdout=slave,
                              stderr=slave) as proc:
            transcript = b""
            try:
                for prompt, answer in [(b"Zeichen): ", first), (b"wiederholen: ", second)]:
                    if answer is None:
                        break
                    while prompt not in transcript:
                        assert select.select([master], [], [], 10)[0], "Prompt fehlt"
                        transcript += os.read(master, 4096)
                    os.write(master, answer)
                assert (proc.wait(timeout=10) == 0) == success
                while select.select([master], [], [], 0.1)[0]:
                    transcript += os.read(master, 4096)
                assert first.strip() not in transcript
                if second:
                    assert second.strip() not in transcript
            finally:
                if proc.poll() is None:
                    proc.kill()
    finally:
        os.close(master)
        os.close(slave)


with tempfile.TemporaryDirectory() as directory:
    path = Path(directory) / "data/database/home.sqlite"
    path.parent.mkdir(parents=True)
    db = sqlite3.connect(path)
    db.executescript((root / "migration.sql").read_text())
    db.executescript("""
        PRAGMA user_version=3;
        INSERT INTO home(id,name,hash) VALUES(1,'QA','old');
        INSERT INTO sessions VALUES('test',1);
    """)
    password = ("Ä" + secrets.token_hex(18)).encode()
    reset(directory, b"\x03", None, False)
    reset(directory, b"short\n", None, False)
    reset(directory, password+b"\n", secrets.token_hex(18).encode()+b"\n", False)
    assert db.execute("SELECT hash FROM home").fetchone() == ("old",)
    assert db.execute("SELECT count(*) FROM sessions").fetchone() == (1,)
    reset(directory, password+b"\n", password+b"\n", True)
    salt, key = db.execute("SELECT hash FROM home WHERE name='QA'").fetchone()[0].split(".")
    assert hashlib.scrypt(password, salt=salt.encode(), n=131072, r=8, p=1,
                          maxmem=256*1024*1024).hex() == key
    assert db.execute("SELECT count(*) FROM sessions").fetchone() == (0,)
    db.close()
    print("CLI reset OK")
