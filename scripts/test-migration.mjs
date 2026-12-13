import { DatabaseSync } from "node:sqlite";
import { mkdirSync, mkdtempSync, readFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { open, saveBatch, snapshot } from "../lib/db.ts";

const dir = mkdtempSync(tmpdir() + "/em-v1-");
const storage = resolve("scripts/storage.mjs");
copyFileSync("package.json", dir + "/package.json");
const schema = readFileSync("migration.sql", "utf8");
process.chdir(dir);
mkdirSync("data/database", { recursive: true });
const old = new DatabaseSync("data/database/home.sqlite");
old.exec(schema);
old.exec(`
INSERT INTO meters (id,medium,start,initial) VALUES(1,'Strom','2024-01-01','10'),(2,'Gas','2024-01-02','11');
INSERT INTO readings (meter,date,value) VALUES(1,'2024-02-01','20');
INSERT INTO contracts (id,meter,provider,number) VALUES(1,1,'A','0005-V'),(2,2,'A',NULL);
INSERT INTO invoices (contract,number,total) VALUES(1,'ALT','12.34');
`);
old.close();
const db = open();
assert.equal(db.prepare("PRAGMA user_version").get().user_version, 3);
const previous = snapshot().contracts.find((c) => c.id === 1);
assert.equal(previous.number, "0005-V");
assert.equal(previous.customerNumber, null);
assert.equal(snapshot().meters[0].multiplier, "1");
assert.equal(snapshot().meters[0].allocation, "Linear");
assert.equal(snapshot().invoices[0].total, "12.34");
assert.equal(snapshot().readings[0].value, "20");
const item = {
  medium: "Strom",
  contract: "1",
  start: "2024-01-01",
  end: "2024-01-31",
  usage: "10",
  total: "20",
  paid: "25",
};
const part = { ...item, work: "10", base: "10", tax: "0", source: "Gemessen" };
const plan = [{ contract: "1", amount: "25", date: "2024-02-15" }];
const batch = {
  number: "NEU",
  items: [
    { ...item, positions: [part] },
    {
      ...item,
      contract: "2",
      medium: "Gas",
      start: "2024-01-02",
      positions: [],
    },
  ],
  plan,
};
function write(data) {
  db.exec("BEGIN IMMEDIATE");
  try {
    saveBatch(data, false);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
write(batch);
assert.equal(snapshot().invoices.length, 3);
assert.equal(snapshot().positions.length, 1);
assert.throws(
  () => write({ ...batch, number: "Duplikat" }),
  /bereits eine Zahlung/,
);
assert.throws(
  () =>
    write({
      ...batch,
      number: "Überlappung",
      items: [{ ...item, positions: [part, part] }],
    }),
  /überschneiden/,
);
assert.equal(snapshot().invoices.length, 3);
assert.equal(snapshot().positions.length, 1);
assert.equal(snapshot().payments.length, 1);
const run = (...args) =>
  execFileSync(process.execPath, [storage, ...args], { encoding: "utf8" });
const id = run("backup").trim().split(" ")[1];
db.exec("DELETE FROM invoices");
assert.equal(snapshot().positions.length, 0);
db.close();
run("restore", id);
const restored = new DatabaseSync("data/database/home.sqlite");
assert.equal(restored.prepare("SELECT count(*) n FROM positions").get().n, 1);
assert.equal(restored.prepare("SELECT count(*) n FROM invoices").get().n, 3);
restored.close();
console.log(
  "Migration, Sammelrechnung, Transaktionsabbruch und Sicherung Schema 3 geprüft",
);
