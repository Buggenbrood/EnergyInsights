import { contractWarning, tariffWarning } from "./contracts.ts";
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
  if (db.prepare("pragma user_version").get()?.user_version === 1)
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE meters ADD COLUMN multiplier TEXT NOT NULL DEFAULT '1';
      ALTER TABLE meters ADD COLUMN allocation TEXT NOT NULL DEFAULT 'Linear';
      CREATE TABLE positions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, invoice INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
        start TEXT NOT NULL, end TEXT NOT NULL CHECK(end>=start), usage TEXT NOT NULL, work TEXT NOT NULL, base TEXT NOT NULL, tax TEXT NOT NULL,
        source TEXT NOT NULL, UNIQUE(invoice,start)
      );
      PRAGMA user_version=2;
      COMMIT;`);
  if (db.prepare("pragma user_version").get()?.user_version === 2)
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE contracts ADD COLUMN customerNumber TEXT;
      PRAGMA user_version=3;
      COMMIT;`);
  if (db.prepare("pragma user_version").get()?.user_version !== 3)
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
  optionalEnd = date
    .or(z.literal(""))
    .nullish()
    .transform((v) => v || null),
  number = str,
  optionalReference = z
    .string()
    .trim()
    .max(150)
    .nullish()
    .transform((v) => v || null),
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
    multiplier: pos.optional(),
    allocation: z.enum(["Linear", "Saisonal"]).optional(),
    note,
  }),
  readings: z.object({
    meter,
    date,
    value: num,
    kind: z.enum([
      "Abgelesen",
      "Geschätzt",
      "Maschinell geschätzt",
      "Versorger",
      "Importiert",
      "Automatisch",
      "Korrigiert",
    ]),
    note,
  }),
  contracts: z.object({
    meter,
    name,
    provider: str,
    start,
    end: optionalEnd,
    number: optionalReference,
    customerNumber: optionalReference,
  }),
  tariffs: z.object({
    contract,
    start,
    end: optionalEnd,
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
    positions: db.prepare("SELECT * FROM positions ORDER BY start").all(),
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
    if (
      key === "invoices" &&
      old &&
      db.prepare("SELECT 1 FROM positions WHERE invoice=?").get(pk)
    )
      throw new Invalid(
        "Bitte die vollständige Rechnung mit Positionen bearbeiten.",
      );
    if (key === "contracts" && "provider" in data) {
      const contracts = db
        .prepare(
          "SELECT id,meter,start,end,name,provider FROM contracts WHERE meter=?",
        )
        .all(data.meter);
      const warning = contractWarning(
        contracts.map((c) => ({
          id: String(c.id),
          meter: String(c.meter),
          start: String(c.start),
          end: c.end ? String(c.end) : null,
          name: String(c.name),
          provider: String(c.provider),
        })),
        { ...data, id: pk },
      );
      if (warning) throw new Invalid(warning);
    }
    if (key === "tariffs" && "price" in data) {
      const tariffs = db
        .prepare(
          "SELECT id, start, end FROM tariffs WHERE contract=? ORDER BY start",
        )
        .all(data.contract);
      const warning = tariffWarning(
        tariffs.map((t) => ({
          contract: data.contract,
          id: String(t.id),
          start: String(t.start),
          end: t.end ? String(t.end) : null,
        })),
        { ...data, id: pk },
      );
      if (warning) throw new Invalid(warning);
    }
    if ("end" in data && data.end && data.end < data.start)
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
  if (
    (key === "contracts" || key === "tariffs") &&
    db
      .prepare(
        "SELECT 1 FROM tariffs t JOIN contracts c ON c.id=t.contract WHERE t.start<c.start OR (c.end IS NOT NULL AND (t.start>c.end OR t.end>c.end))",
      )
      .get()
  )
    throw new Invalid(
      "Tarif außerhalb der Vertragslaufzeit. Bitte zuerst die betroffene Tarifversion prüfen.",
    );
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

const position = z.object({
  start,
  end,
  usage: num,
  work: num,
  base: num,
  tax: num,
  source: z.enum([
    "Gemessen",
    "Maschinell geschätzt",
    "Versorger",
    "Unbekannt",
  ]),
});
const line = models.invoices.omit({ number: true }).extend({
  id: id.optional(),
  positions: z.array(position).max(120),
  medium: z.enum(["Strom", "Wasser", "Gas"]),
});
const planned = z.object({ date, contract, amount: pos });
const paymentStatus = z.enum(["Geplant", "Offen", "Bezahlt"]);
export function setPaymentDateStatus(input: unknown) {
  const group = z
    .object({
      date,
      paid: z.boolean(),
      payments: z.array(z.object({ id, status: paymentStatus })).min(1),
    })
    .parse(input);
  const db = open();
  const expected = new Map(group.payments.map((p) => [p.id, p.status]));
  const current = db
    .prepare(
      "SELECT id,status FROM payments WHERE date=? AND status<>'Erstattung'",
    )
    .all(group.date);
  if (
    expected.size !== group.payments.length ||
    current.length !== expected.size ||
    current.some((p) => expected.get(Number(p.id)) !== p.status)
  )
    throw new Invalid(
      "Die Zahlungen dieses Termins wurden geändert. Bitte neu laden.",
    );
  db.prepare(
    "UPDATE payments SET status=? WHERE date=? AND status<>'Erstattung'",
  ).run(group.paid ? "Bezahlt" : "Geplant", group.date);
}
export function togglePayment(row: unknown, input: unknown) {
  const { status } = z.object({ status: paymentStatus }).parse(input);
  const updated = open()
    .prepare("UPDATE payments SET status=? WHERE id=? AND status=?")
    .run(status === "Bezahlt" ? "Geplant" : "Bezahlt", id.parse(row), status);
  if (!updated.changes)
    throw new Invalid(
      "Zahlung wurde zwischenzeitlich geändert. Bitte neu laden.",
    );
}
export function saveBatch(input: unknown, planOnly: boolean, monthly = false) {
  const db = open();
  const batch = z
    .object({
      number: planOnly ? note : str,
      items: z.array(line).max(30),
      plan: z.array(planned).max(500),
    })
    .parse(input);
  if (planOnly ? !batch.plan.length || batch.items.length : !batch.items.length)
    throw new Invalid("Bitte Einträge ergänzen.");
  const seen = new Set<number>();
  let provider = "";
  for (const item of batch.items) {
    const c = db
      .prepare(
        "SELECT c.provider,m.medium FROM contracts c JOIN meters m ON c.meter=m.id WHERE c.id=?",
      )
      .get(item.contract);
    if (!c || c.medium !== item.medium)
      throw new Invalid("Vertrag passt nicht zum Medium.");
    if (provider && provider !== c.provider)
      throw new Invalid(
        "Eine Sammelrechnung muss vom selben Versorger stammen.",
      );
    provider = String(c.provider);
    if (item.end < item.start || seen.has(item.contract))
      throw new Invalid("Zeitraum oder doppelte Vertragszuordnung prüfen.");
    seen.add(item.contract);
    if (
      db
        .prepare(
          "SELECT 1 FROM invoices WHERE number=? AND contract=? AND id<>?",
        )
        .get(batch.number, item.contract, item.id || 0)
    )
      throw new Invalid("Diese Rechnung ist für den Vertrag bereits erfasst.");
    const values = [
      item.contract,
      item.start,
      item.end,
      batch.number,
      item.total,
      item.paid,
      item.usage,
    ];
    let pk = item.id;
    if (pk) {
      if (
        !db
          .prepare(
            "UPDATE invoices SET contract=?, start=?,end=?,number=?,total=?,paid=?,usage=? WHERE id=? AND contract=?",
          )
          .run(...values, pk, item.contract).changes
      )
        throw new Invalid("Rechnung oder Vertrag geändert.");
      db.prepare("DELETE FROM positions WHERE invoice=?").run(pk);
    } else
      pk = Number(
        db
          .prepare(
            "INSERT INTO invoices(contract,start,end,number,total,paid,usage) VALUES (?,?,?,?,?,?,?)",
          )
          .run(...values).lastInsertRowid,
      );
    let previous = "";
    for (const p of item.positions.sort((a, b) =>
      a.start.localeCompare(b.start),
    )) {
      if (
        p.start <= previous ||
        p.start < item.start ||
        p.end > item.end ||
        p.end < p.start
      )
        throw new Invalid(
          "Positionen dürfen sich nicht überschneiden und müssen im Abrechnungszeitraum liegen.",
        );
      db.prepare(
        "INSERT INTO positions(invoice,start,end,usage,work,base,tax,source) VALUES (?,?,?,?,?,?,?,?)",
      ).run(pk, p.start, p.end, p.usage, p.work, p.base, p.tax, p.source);
      previous = p.end;
    }
  }
  for (const p of batch.plan) {
    if (
      monthly &&
      (!/^\d+(\.\d{1,2})?$/.test(p.amount) ||
        !db
          .prepare(
            "SELECT 1 FROM contracts WHERE id=? AND start<=? AND (end IS NULL OR end>=?)",
          )
          .get(p.contract, p.date, p.date))
    )
      throw new Invalid("Bitte Betrag und Vertragslaufzeit prüfen.");
    if (!planOnly && !seen.has(p.contract))
      throw new Invalid("Zahlung gehört nicht zur Rechnung.");
    if (
      db
        .prepare(
          "SELECT 1 FROM payments WHERE date=? AND contract=? AND status<>'Erstattung'",
        )
        .get(p.date, p.contract)
    )
      throw new Invalid(
        "Für diesen Vertrag besteht bereits eine Zahlung am " +
          p.date +
          ". Bitte den Termin prüfen.",
      );
    db.prepare(
      "INSERT INTO payments(contract,date,amount,status,note) VALUES (?,?,?,'Geplant',?)",
    ).run(
      p.contract,
      p.date,
      p.amount,
      batch.number ? "Abschlagsplan · " + batch.number : "Abschlagsplan",
    );
  }
}
