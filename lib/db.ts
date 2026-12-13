import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { z } from "zod";
import D from "decimal.js";
let connection: DatabaseSync;
export function open() {
  if (connection) return connection;
  for (const dir of [
    "database",
    "documents",
    "photos",
    "backups",
    "config",
    "logs",
  ])
    mkdirSync("data/" + dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync("data/database/home.sqlite");
  db.exec(
    "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL",
  );
  if (db.prepare("pragma user_version").get()?.user_version === 0)
    db.exec(readFileSync("migration.sql", "utf8"));
  if (db.prepare("pragma user_version").get()?.user_version !== 1)
    throw Error();
  db.exec(
    "CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,category TEXT,meter INTEGER REFERENCES meters,contract INTEGER REFERENCES contracts,invoice INTEGER REFERENCES invoices,body BLOB,stamp TEXT DEFAULT CURRENT_TIMESTAMP)",
  );
  return (connection = db);
}
const str = z.string().trim().min(1).max(150),
  note = z.string().max(2000),
  num = z.string().regex(/^\d{1,12}(\.\d{1,8})?$/),
  pos = num.refine((v) => +v > 0),
  date = z.iso.date().refine((v) => v >= "1900-01-01" && v <= "2200-12-31"),
  id = z.coerce.number().int().positive(),
  meter = id,
  contract = id,
  start = date,
  end = date,
  number = str,
  name = str;
export const household = z.object({
  name,
  people: id.max(999),
  area: pos,
  budget: num,
});
const models = {
  meters: z.object({
    name,
    number,
    medium: z.enum(["Strom", "Gas", "Wasser"]),
    start,
    initial: num,
    interval: id.max(3650),
    role: z.enum(["Hauptzähler", "Unterzähler"]),
    status: z.enum(["Aktiv", "Archiv"]),
    limitValue: num,
    note,
  }),
  readings: z.object({
    meter,
    date,
    value: num,
    kind: z.enum([
      "Abgelesen",
      "Geschätzt",
      "Versorger",
      "Importiert",
      "Automatisch",
      "Korrigiert",
    ]),
    note,
  }),
  contracts: z.object({ meter, name, provider: str, start, end, number }),
  tariffs: z.object({
    contract,
    start,
    end,
    price: num,
    base: num,
    unit: z.enum(["Monat", "Tag", "Jahr"]),
    heat: pos,
    factor: pos,
    sewer: num,
    tax: num,
    fees: num,
    bonus: num,
  }),
  payments: z.object({
    contract,
    date,
    amount: pos,
    status: z.enum(["Bezahlt", "Geplant", "Erstattung", "Offen"]),
    note,
  }),
  invoices: z.object({
    contract,
    start,
    end,
    number,
    total: num,
    paid: num,
    usage: num,
  }),
};
export function snapshot() {
  const db = open();
  const rows = Object.fromEntries(
    Object.keys(models).map((key) => [
      key,
      db
        .prepare(
          `SELECT * FROM ${key} ORDER BY ${key === "readings" ? "date" : "id"} DESC`,
        )
        .all(),
    ]),
  );
  return {
    ...rows,
    history: db
      .prepare(
        "SELECT * FROM history WHERE action <> 'Tarifkorrektur' ORDER BY id DESC LIMIT 100",
      )
      .all(),
    corrections: db
      .prepare(
        "SELECT * FROM history WHERE action = 'Tarifkorrektur' ORDER BY id DESC",
      )
      .all(),
  };
}
export class Invalid extends Error {}
export function save(
  key: string,
  input: unknown,
  row: unknown,
  remove: boolean,
) {
  if (!Object.hasOwn(models, key)) throw new Invalid("Unbekannter Bereich");
  const db = open(),
    pk = row ? id.parse(row) : 0;
  const old = db.prepare("SELECT * FROM " + key + " WHERE id=?").get(pk);
  if (pk && !old) throw new Invalid("Eintrag fehlt");
  if (remove) db.prepare("DELETE FROM " + key + " WHERE id=?").run(pk);
  else {
    const data = models[key as keyof typeof models].parse(input);
    if (
      old &&
      key === "tariffs" &&
      "contract" in data &&
      data.contract !== old.contract
    )
      throw new Invalid(
        "Der Vertrag einer Tarifversion kann nicht gewechselt werden.",
      );
    if ("end" in data && data.end < data.start)
      throw new Invalid("Ende liegt vor Beginn");
    if (key === "readings" || key === "meters") {
      const today = new Date().toLocaleDateString("sv-SE", {
        timeZone: "Europe/Berlin",
      });
      if (
        ("date" in data ? data.date : "start" in data ? data.start : "") > today
      )
        throw new Invalid("Datum liegt in der Zukunft");
    }
    const cols = Object.keys(data);
    db.prepare(
      pk
        ? "UPDATE " +
            key +
            " SET " +
            cols.map((c) => c + "=?") +
            " WHERE id=" +
            pk
        : "INSERT INTO " +
            key +
            " (" +
            cols +
            ") VALUES (" +
            cols.map(() => "?") +
            ")",
    ).run(...Object.values(data));
  }
  for (const [table, parent] of [
    ["contracts", "meter"],
    ["tariffs", "contract"],
  ]) {
    if (
      db
        .prepare(
          "SELECT 1 FROM " +
            table +
            " a JOIN " +
            table +
            " b ON a.id<b.id AND a." +
            parent +
            "=b." +
            parent +
            " AND a.start<=b.end AND a.end>=b.start",
        )
        .get()
    )
      throw new Invalid("Zeiträume überschneiden sich");
  }
  if (
    db
      .prepare(
        "SELECT 1 FROM tariffs t JOIN contracts c ON c.id=t.contract WHERE t.start<c.start OR t.end>c.end",
      )
      .get()
  )
    throw new Invalid("Tarif außerhalb der Vertragslaufzeit");
  for (const m of db.prepare("SELECT * FROM meters").all()) {
    let prev = String(m.initial);
    const limit = +String(m.limitValue);
    if (limit && +prev >= limit) throw new Invalid("Überlaufgrenze zu niedrig");
    for (const r of db
      .prepare("SELECT * FROM readings WHERE meter=? ORDER BY date")
      .all(m.id)) {
      if (String(r.date) <= String(m.start))
        throw new Invalid("Ablesung muss nach dem Anfangsstand liegen");
      if (limit ? +String(r.value) >= limit : new D(String(r.value)).lt(prev))
        throw new Invalid(
          "Rückläufiger Stand oder Überlaufgrenze überschritten",
        );
      prev = String(r.value);
    }
  }
  if (key === "tariffs" && old && !remove) {
    const current = models.tariffs.parse(input);
    if (
      Object.entries(current).some(([field, value]) => old[field] !== value)
    ) {
      db.prepare(
        "INSERT INTO history(action,record) VALUES ('Tarifkorrektur',?)",
      ).run(JSON.stringify({ old, new: current }));
    }
  }
  if (key === "readings")
    db.prepare("INSERT INTO history(action,record) VALUES (?,?)").run(
      remove ? "Gelöscht" : pk ? "Geändert" : "Erfasst",
      JSON.stringify({
        old,
        new: remove ? null : models.readings.parse(input),
      }),
    );
}
