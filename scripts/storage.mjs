import { DatabaseSync, backup } from "node:sqlite";
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
const root = "data/backups/",
  live = "data/database/home.sqlite",
  secret = "data/config/backup.key";
const [action, id] = process.argv.slice(2);
function check(db) {
  if (
    ![1, 2, 3].includes(db.prepare("pragma user_version").get().user_version) ||
    db.prepare("pragma integrity_check").get().integrity_check !== "ok" ||
    db.prepare("pragma foreign_key_check").get()
  )
    throw Error("Schema oder Integrität ungültig");
}
function signature(file) {
  return createHmac("sha256", readFileSync(secret))
    .update(readFileSync(file))
    .digest("hex");
}
async function create(recovery = false) {
  if (!existsSync(secret))
    writeFileSync(secret, randomBytes(32), { mode: 0o600, flag: "wx" });
  const name = Date.now() + "-" + randomBytes(4).toString("hex");
  const file = root + name + ".sqlite";
  const db = new DatabaseSync(live, { readOnly: true });
  if (!recovery) check(db);
  const schema = db.prepare("pragma user_version").get().user_version;
  await backup(db, file);
  db.close();
  const copy = new DatabaseSync(file);
  copy.exec("PRAGMA journal_mode=DELETE");
  if (!recovery) {
    copy.exec("DELETE FROM sessions");
    check(copy);
  }
  copy.close();
  writeFileSync(
    file + ".json",
    JSON.stringify({
      name,
      schema: recovery ? "recovery" : schema,
      version: JSON.parse(readFileSync("package.json", "utf8")).version,
      created: new Date(),
      hmac: signature(file),
    }),
    { flag: "wx", mode: 0o600 },
  );
  console.log("Sicherung", name);
}
if (action === "backup") await create();
else if (
  ["restore", "rollback"].includes(action) &&
  /^\d{13}-[a-f0-9]{8}$/.test(id)
) {
  const file = root + id + ".sqlite",
    meta = JSON.parse(readFileSync(file + ".json", "utf8"));
  if (
    ![1, 2, 3].includes(meta.schema) ||
    meta.name !== id ||
    signature(file) !== meta.hmac
  )
    throw Error("Signatur ungültig");
  const source = new DatabaseSync(file, { readOnly: true });
  check(source);
  if (existsSync(live)) {
    await create(action === "rollback");
    const target = new DatabaseSync(live);
    target.exec("PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE");
    target.close();
  }
  if (existsSync(live + "-wal") || existsSync(live + "-shm"))
    throw Error("Datenbank belegt");
  const temp = live + "." + randomBytes(12).toString("hex");
  await backup(source, temp);
  source.close();
  const staged = new DatabaseSync(temp);
  check(staged);
  staged.close();
  renameSync(temp, live);
  console.log("Wiederhergestellt", id);
} else throw Error("Aktion oder Kennung ungültig");
