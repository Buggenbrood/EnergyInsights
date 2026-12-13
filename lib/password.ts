import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 12 && value.length <= 256;
}
function derive(password: string, salt: string) {
  return scryptSync(password, salt, 64, {
    N: 131072,
    maxmem: 256 * 1024 * 1024,
  });
}
export function passwordHash(password: string) {
  if (!validPassword(password)) throw Error("Ungültige Passwortlänge");
  const salt = randomBytes(16).toString("hex");
  return salt + "." + derive(password, salt).toString("hex");
}
export function matchesPassword(password: string, hash: unknown) {
  if (
    typeof hash !== "string" ||
    !/^([a-f0-9]{32})\.([a-f0-9]{128})$/.test(hash)
  )
    return false;
  const [salt, key] = hash.split(".");
  return timingSafeEqual(derive(password, salt), Buffer.from(key, "hex"));
}
// Both entry points hold a write transaction through session revocation.
export function replacePassword(db: DatabaseSync, password: string) {
  if (!db.isTransaction) throw Error("Transaktion erforderlich");
  if (
    db.prepare("UPDATE home SET hash=? WHERE id=1").run(passwordHash(password))
      .changes !== 1
  )
    throw Error("Haushalt fehlt");
  db.exec("DELETE FROM sessions");
}
