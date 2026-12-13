import { DatabaseSync } from "node:sqlite";
import {
  copyFileSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  appendFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
const cwd = mkdtempSync(tmpdir() + "/em-test-");
for (const d of ["database", "config", "backups"])
  mkdirSync(cwd + "/data/" + d, { recursive: true });
copyFileSync("package.json", cwd + "/package.json");
const live = cwd + "/data/database/home.sqlite";
const db = new DatabaseSync(live);
db.exec(readFileSync("migration.sql", "utf8"));
db.exec(
  "CREATE TABLE sample(body BLOB); INSERT INTO sample VALUES(x'ff00'); INSERT INTO sessions VALUES('fake',1)",
);
const run = (...args) =>
  execFileSync(process.execPath, [resolve("scripts/storage.mjs"), ...args], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
const id = run("backup").trim().split(" ")[1];
const metadata = JSON.parse(
  readFileSync(cwd + "/data/backups/" + id + ".sqlite.json", "utf8"),
);
assert.equal(
  metadata.version,
  JSON.parse(readFileSync("package.json", "utf8")).version,
);
db.exec("DELETE FROM sample");
db.close();
run("restore", id);
const copy = new DatabaseSync(live);
assert.equal(copy.prepare("SELECT hex(body) AS h FROM sample").get().h, "FF00");
assert.equal(copy.prepare("SELECT * FROM sessions").get(), undefined);
copy.exec("PRAGMA user_version=4");
copy.close();
run("rollback", id);
const rolled = new DatabaseSync(live);
assert.equal(rolled.prepare("PRAGMA user_version").get().user_version, 1);
rolled.close();
appendFileSync(cwd + "/data/backups/" + id + ".sqlite", "x");
assert.throws(() => run("restore", id), /Signatur ungültig/);
console.log(
  "Sicherung, Wiederherstellung und Manipulationsprüfung erfolgreich",
);
