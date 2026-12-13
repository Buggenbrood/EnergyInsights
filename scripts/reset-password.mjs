import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { replacePassword, validPassword } from "../lib/password.ts";

async function main() {
  if (
    process.argv.length !== 2 ||
    !process.stdin.isTTY ||
    !process.stdout.isTTY
  )
    throw Error("Interaktives Terminal ohne Argumente erforderlich.");
  const file = "data/database/home.sqlite";
  if (!existsSync(file))
    throw Error(
      "Keine Datenbank gefunden. Im Installationsverzeichnis starten.",
    );
  const db = new DatabaseSync(file);
  try {
    db.exec("PRAGMA busy_timeout=5000");
    if (
      db.prepare("PRAGMA user_version").get().user_version !== 3 ||
      !db.prepare("SELECT 1 FROM home WHERE id=1").get()
    )
      throw Error("Haushalt fehlt oder Schema nicht unterstützt.");
    const muted = new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    });
    const input = createInterface({
      input: process.stdin,
      output: muted,
      terminal: true,
      historySize: 0,
    });
    const abort = new AbortController();
    input.on("SIGINT", () => input.close());
    input.on("close", () => abort.abort());
    async function ask(prompt) {
      if (abort.signal.aborted) throw Error("Abbruch");
      process.stdout.write(prompt);
      try {
        return await input.question("", { signal: abort.signal });
      } finally {
        process.stdout.write("\n");
      }
    }
    let password;
    try {
      console.log(
        "Notfallzugang · Alle Sitzungen werden beim Speichern beendet.",
      );
      password = await ask("Neues Passwort (12 bis 256 Zeichen): ");
      if (!validPassword(password)) throw Error("Passwortlänge ungültig.");
      if (password !== (await ask("Passwort wiederholen: ")))
        throw Error("Die Passwörter stimmen nicht überein.");
    } finally {
      input.close();
    }
    db.exec("BEGIN IMMEDIATE");
    replacePassword(db, password);
    db.exec("COMMIT");
    console.log("Passwort geändert. Bitte erneut anmelden.");
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
    db.close();
  }
}
main().catch((e) => {
  console.error(
    e.name === "AbortError"
      ? "Abgebrochen."
      : e.code
        ? "Datenbank oder Terminal nicht verfügbar."
        : e.message,
  );
  process.exitCode = 1;
});
