import { dueDate } from "../lib/installments";
import { useState } from "react";
import D from "decimal.js";
import { Data, Row, calculate, iso, day } from "../lib/calc";
import {
  Bill,
  Part,
  Item,
  emptyPart,
  emptyItem,
  groups,
  positionCheck,
} from "../lib/billing";
import { duration, periodDays } from "../lib/units";
import { readBill } from "../lib/invoice-pdf";
import { contractLabel, media, today } from "./forms";

const money = (n: D.Value) => new D(n).toFixed(2).replace(".", ",") + " €";
const qty = (n: D.Value) =>
  new D(n).toDecimalPlaces(4).toFixed().replace(".", ",");
const de = (s: string) => s.split("-").reverse().join(".");
const balance = (v: D) =>
  v.isZero()
    ? "Ausgeglichen"
    : (v.gt(0) ? "Guthaben " : "Nachzahlung ") + money(v.abs());
const sum = (values: D.Value[]) =>
  values.reduce<D>((a, b) => a.plus(b), new D(0));
const unit = (medium: string) => (medium === "Wasser" ? "m³" : "kWh");
const meterFor = (db: Data, id: string) =>
  db.meters.find((m) => m.id === db.contracts.find((c) => c.id === id)?.meter);

function Dates({
  value,
  set,
}: {
  value: Pick<Part, "start" | "end">;
  set: (key: "start" | "end", v: string) => void;
}) {
  return (
    <>
      {(["start", "end"] as const).map((key) => (
        <label key={key}>
          {key === "start" ? "Von" : "Bis einschließlich"}
          <input
            required
            type="date"
            value={value[key]}
            onChange={(e) => set(key, e.target.value)}
          />
        </label>
      ))}
    </>
  );
}
function Amount({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        min="0"
        required
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function BillEditor({
  db,
  initial,
  planOnly,
  save,
  busy,
  error,
}: {
  db: Data;
  initial: Bill;
  planOnly: boolean;
  save: (bill: Bill) => void;
  busy: boolean;
  error: string;
}) {
  const [draft, setDraft] = useState(initial),
    [loading, load] = useState(false),
    [issue, warn] = useState(""),
    [imported, preview] = useState(false),
    [includePlan, include] = useState(planOnly);
  const [count, countTo] = useState("12");
  function change(edit: (bill: Bill) => void) {
    setDraft((old) => {
      const copy = structuredClone(old);
      edit(copy);
      return copy;
    });
  }
  const dates = draft.plan;
  function setItem(i: number, values: Partial<Item>) {
    change((b) => Object.assign(b.items[i], values));
  }
  function setPart(i: number, j: number, values: Partial<Part>) {
    change((b) => Object.assign(b.items[i].positions[j], values));
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const plan = includePlan
          ? dates.map((p) => ({
              ...p,
              contract: planOnly
                ? p.contract
                : draft.items[Number(p.contract)]?.contract || "",
            }))
          : [];
        save({ ...draft, plan });
      }}
    >
      {!planOnly && (
        <>
          {!initial.items[0]?.id && (
            <>
              <label>
                Rechnung als PDF einlesen (optional)
                <input
                  type="file"
                  accept="application/pdf"
                  disabled={loading}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    e.target.value = "";
                    if (
                      (draft.number ||
                        draft.items[0]?.total ||
                        draft.items.length > 1) &&
                      !confirm("Aktuelle Eingaben in dieser Vorschau ersetzen?")
                    )
                      return;
                    load(true);
                    warn("");
                    try {
                      const bill = await readBill(f, db);
                      setDraft(bill);
                      preview(true);
                      include(false);
                    } catch (err) {
                      warn(
                        err instanceof Error &&
                          /^(Keine passenden|PDF zu groß|Bitte eine PDF|Maximal|Zu viele)/.test(
                            err.message,
                          )
                          ? err.message
                          : "PDF nicht lesbar. Bitte eine unverschlüsselte Text-PDF verwenden.",
                      );
                    } finally {
                      load(false);
                    }
                  }}
                />
              </label>
              <small>
                Lokale Erkennung für Text-PDFs bis 5 MiB. Die Datei bleibt im
                Browser. Zählerstände und Tarife werden nicht verändert.
              </small>
              {loading && <p role="status">PDF wird gelesen …</p>}
              {imported && (
                <p className="notice">
                  Vorschau · {draft.items.length}{" "}
                  {draft.items.length === 1 ? "Medium" : "Medien"} ·{" "}
                  {draft.items.reduce((a, i) => a + i.positions.length, 0)}{" "}
                  {draft.items.reduce((a, i) => a + i.positions.length, 0) === 1
                    ? "Position"
                    : "Positionen"}{" "}
                  · {dates.length} Teilzahlungen. Bitte alle Werte und
                  Zuordnungen prüfen.
                </p>
              )}
              <strong role="alert">{issue}</strong>
            </>
          )}
          <label>
            Rechnungsnummer
            <input
              required
              maxLength={150}
              value={draft.number}
              onChange={(e) => setDraft({ ...draft, number: e.target.value })}
            />
          </label>
          {draft.items.every((item) =>
            [item.total, item.paid].every((n) =>
              /^\d{1,12}(\.\d{1,8})?$/.test(n),
            ),
          ) && (
            <p role="status">
              Brutto {money(sum(draft.items.map((item) => item.total)))} ·
              Abschläge {money(sum(draft.items.map((item) => item.paid)))} ·{" "}
              <b>
                {balance(
                  sum(
                    draft.items.map((item) =>
                      new D(item.paid).minus(item.total),
                    ),
                  ),
                )}
              </b>
            </p>
          )}
          {draft.items.map((item, i) => {
            const contracts = db.contracts.filter(
              (c) => meterFor(db, c.id)?.medium === item.medium,
            );
            return (
              <section key={i}>
                <div className="title">
                  <h3>
                    {item.medium} · {i + 1}
                  </h3>
                  {!item.id && draft.items.length > 1 && (
                    <button
                      type="button"
                      className="warn"
                      onClick={() =>
                        change((b) => {
                          b.items.splice(i, 1);
                          b.plan = b.plan
                            .filter((p) => Number(p.contract) !== i)
                            .map((p) =>
                              Number(p.contract) > i
                                ? {
                                    ...p,
                                    contract: String(Number(p.contract) - 1),
                                  }
                                : p,
                            );
                        })
                      }
                    >
                      Abschnitt entfernen
                    </button>
                  )}
                </div>
                <div className="fields">
                  <label>
                    Medium
                    <select
                      value={item.medium}
                      disabled={!!item.id || imported}
                      onChange={(e) =>
                        setItem(i, { medium: e.target.value, contract: "" })
                      }
                    >
                      {media.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Vertrag
                    <select
                      required
                      disabled={!!item.id}
                      value={item.contract}
                      onChange={(e) => setItem(i, { contract: e.target.value })}
                    >
                      <option value="">Bitte zuordnen</option>
                      {contracts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {contractLabel(c)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Dates
                    value={item}
                    set={(key, v) => setItem(i, { [key]: v })}
                  />
                  <Amount
                    label={"Verbrauch " + unit(item.medium)}
                    value={item.usage}
                    set={(usage) => setItem(i, { usage })}
                  />
                  <Amount
                    label="Gesamtkosten brutto €"
                    value={item.total}
                    set={(total) => setItem(i, { total })}
                  />
                  <Amount
                    label="Berücksichtigte Abschläge €"
                    value={item.paid}
                    set={(paid) => setItem(i, { paid })}
                  />
                </div>
                {!contracts.length && (
                  <strong>Für dieses Medium fehlt ein Vertrag.</strong>
                )}
                {item.positions.map((p, j) => (
                  <fieldset key={j}>
                    <legend>
                      Position {j + 1} · {de(p.start)} – {de(p.end)}
                    </legend>
                    <div className="fields">
                      <Dates
                        value={p}
                        set={(key, v) => setPart(i, j, { [key]: v })}
                      />
                      <Amount
                        label={"Verbrauch " + unit(item.medium)}
                        value={p.usage}
                        set={(usage) => setPart(i, j, { usage })}
                      />
                      <Amount
                        label="Verbrauchskosten netto €"
                        value={p.work}
                        set={(work) => setPart(i, j, { work })}
                      />
                      <Amount
                        label="Grundkosten netto €"
                        value={p.base}
                        set={(base) => setPart(i, j, { base })}
                      />
                      <Amount
                        label="Umsatzsteuer %"
                        value={p.tax}
                        set={(tax) => setPart(i, j, { tax })}
                      />
                      <label>
                        Art des Endstands
                        <select
                          value={p.source}
                          onChange={(e) =>
                            setPart(i, j, { source: e.target.value })
                          }
                        >
                          {[
                            "Gemessen",
                            "Maschinell geschätzt",
                            "Versorger",
                            "Unbekannt",
                          ].map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <button
                      type="button"
                      className="warn"
                      onClick={() =>
                        change((b) => b.items[i].positions.splice(j, 1))
                      }
                    >
                      Position entfernen
                    </button>
                  </fieldset>
                ))}
                <button
                  type="button"
                  className="soft"
                  onClick={() =>
                    change((b) => {
                      const last = item.positions.at(-1)?.end;
                      b.items[i].positions.push(
                        emptyPart(
                          last ? iso(day(last) + 1) : item.start,
                          item.end,
                        ),
                      );
                    })
                  }
                >
                  + Position
                </button>
              </section>
            );
          })}
          {!imported && (
            <button
              type="button"
              className="soft"
              onClick={() =>
                change((b) =>
                  b.items.push(
                    emptyItem(
                      media.find((m) => !b.items.some((i) => i.medium === m)),
                    ),
                  ),
                )
              }
            >
              + Weiteres Medium
            </button>
          )}
        </>
      )}
      {!!dates.length && !planOnly && (
        <label className="inline-check">
          <input
            type="checkbox"
            checked={includePlan}
            onChange={(e) => include(e.target.checked)}
          />
          Erkannten Zahlungsplan übernehmen ({dates.length} Teilzahlungen)
        </label>
      )}
      {includePlan && (
        <section>
          <h3>Zahlungsplan</h3>
          <p>
            Jede Zeile wird als geplante Zahlung gebucht. Datum und Betrag sind
            einzeln änderbar.
          </p>
          {dates.map((p, i) => (
            <div className="due-row" key={i}>
              <label>
                Vertrag
                <select
                  required
                  value={p.contract}
                  onChange={(e) =>
                    change((b) => {
                      b.plan[i].contract = e.target.value;
                    })
                  }
                >
                  <option value="">Zuordnen</option>
                  {planOnly
                    ? db.contracts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {contractLabel(c)}
                        </option>
                      ))
                    : draft.items.map((item, j) => (
                        <option key={j} value={j}>
                          {item.medium} · {j + 1}
                        </option>
                      ))}
                </select>
              </label>
              <label>
                Fällig am
                <input
                  type="date"
                  required
                  value={p.date}
                  onChange={(e) =>
                    change((b) => {
                      b.plan[i].date = e.target.value;
                    })
                  }
                />
              </label>
              <Amount
                label="Betrag €"
                value={p.amount}
                set={(amount) =>
                  change((b) => {
                    b.plan[i].amount = amount;
                  })
                }
              />
              <button
                type="button"
                className="warn"
                onClick={() => change((b) => b.plan.splice(i, 1))}
              >
                Entfernen
              </button>
            </div>
          ))}
          <button
            type="button"
            className="soft"
            onClick={() =>
              change((b) =>
                b.plan.push({ contract: "", date: today(), amount: "" }),
              )
            }
          >
            + Zahlung
          </button>
          {planOnly && dates.length === 1 && (
            <div className="row">
              <label>
                Anzahl Monate inkl. erstem Termin
                <input
                  type="number"
                  min="2"
                  max="60"
                  value={count}
                  onChange={(e) => countTo(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={
                  !dates[0].date ||
                  !Number.isInteger(+count) ||
                  +count < 2 ||
                  +count > 60
                }
                onClick={() =>
                  change((b) => {
                    const first = b.plan[0];
                    for (let i = 1; i < Number(count); i++) {
                      b.plan.push({
                        ...first,
                        date: dueDate(
                          first.date.slice(0, 7),
                          Number(first.date.slice(8)),
                          i,
                        ),
                      });
                    }
                  })
                }
              >
                Monatlich ergänzen
              </button>
            </div>
          )}
        </section>
      )}
      {imported && (
        <label className="inline-check">
          <input type="checkbox" required />
          Vorschau und Vertragszuordnung geprüft
        </label>
      )}
      <strong role="alert">{error}</strong>
      <button disabled={busy || loading || (planOnly && !dates.length)}>
        Speichern
      </button>
    </form>
  );
}

export function BillList({
  db,
  edit,
  remove,
}: {
  db: Data;
  edit: (rows: Row[]) => void;
  remove: (r: Row) => void;
}) {
  return (
    <>
      {groups(db).map((rows) => {
        const provider = db.contracts.find(
          (c) => c.id === rows[0].contract,
        )!.provider;
        const cost = sum(rows.map((r) => r.total)),
          paid = sum(rows.map((r) => r.paid));
        return (
          <article key={rows[0].id}>
            <small>
              {provider} · {rows.length}{" "}
              {rows.length === 1 ? "Vertrag" : "Verträge"}
            </small>
            <h2>Rechnung {rows[0].number}</h2>
            <div className="row">
              <b>{money(cost)} brutto</b> · {money(paid)} Abschläge ·{" "}
              <b className={paid.lt(cost) ? "negative" : "positive"}>
                {balance(paid.minus(cost))}
              </b>
            </div>
            <button className="soft" onClick={() => edit(rows)}>
              Rechnung bearbeiten
            </button>
            {rows.map((r) => {
              const c = db.contracts.find((c) => c.id === r.contract)!,
                m = meterFor(db, r.contract)!;
              const v = calculate(db, m, r.start, r.end, r.contract),
                days = periodDays(r.start, r.end);
              const incomplete = v.missing || v.priced < days;
              const parts = db.positions.filter((p) => p.invoice === r.id);
              const checks = parts.map((p) =>
                positionCheck(db, m, r.contract, p),
              );
              const gross = sum(checks.map((check) => check.gross)),
                volume = sum(parts.map((p) => p.usage));
              return (
                <section key={r.id}>
                  <h3>
                    {m.medium} · {c.name}
                  </h3>
                  <p>
                    {de(r.start)} – {de(r.end)} · {duration(days)}
                  </p>
                  <b>Rechnung / eigene Werte</b>
                  <p>
                    Verbrauch {qty(r.usage)} / {qty(v.usage)} {unit(m.medium)} ·
                    Brutto {money(r.total)} / {money(v.cost)} · Abschläge{" "}
                    {money(r.paid)} / {money(v.paid)}
                  </p>
                  <p>
                    Saldo {money(new D(r.paid).minus(r.total))} /{" "}
                    {money(v.paid.minus(v.cost))}
                  </p>
                  {incomplete ? (
                    <strong>
                      Mess- oder Tariflücken. Eigene Werte sind Teilsummen.
                    </strong>
                  ) : (
                    <b>
                      Rechnung minus eigene Kosten{" "}
                      {money(new D(r.total).minus(v.cost))}
                    </b>
                  )}
                  {!!parts.length && (
                    <>
                      <p>
                        Summe der Positionen inkl. Steuer {money(gross)} ·
                        Differenz zum Rechnungsbetrag{" "}
                        {money(new D(r.total).minus(gross))} ·
                        Verbrauchsdifferenz {qty(new D(r.usage).minus(volume))}{" "}
                        {unit(m.medium)}
                      </p>
                      {sum(
                        parts.map((p) => periodDays(p.start, p.end)),
                      ).toNumber() !== days && (
                        <strong>
                          Positionen decken nicht den gesamten Zeitraum ab.
                        </strong>
                      )}
                      <small>
                        Rundung, Schätzungen und weitere Gebühren können
                        Differenzen erklären. Für den Nettovergleich Tarife
                        netto mit zusätzlicher Steuer hinterlegen.
                      </small>
                      {parts.map((p, i) => {
                        const { v: own, full, gross: amount } = checks[i];
                        return (
                          <details key={p.id} className="check-line">
                            <summary>
                              {de(p.start)} – {de(p.end)} · {money(amount)} ·{" "}
                              {full
                                ? "Differenz " + money(amount.minus(own.cost))
                                : "Datenlücke"}
                            </summary>
                            <p>Endstand laut Rechnung · {p.source}</p>
                            <p>
                              Eigene Basis ·{" "}
                              {own.estimated
                                ? "Mit Schätzwerten"
                                : "Ohne als geschätzt markierte Stände"}{" "}
                              ·{" "}
                              {!full
                                ? "Datenlücke"
                                : own.interpolated
                                  ? own.seasonal
                                    ? "saisonal verteilt"
                                    : "linear verteilt"
                                  : "vollständige Messintervalle"}
                            </p>
                            <b>Rechnung / eigene Werte / Differenz</b>
                            {(
                              [
                                ["Verbrauch", new D(p.usage), own.usage],
                                ["Arbeit netto", new D(p.work), own.netWork],
                                [
                                  "Grundpreis netto",
                                  new D(p.base),
                                  own.netBase,
                                ],
                                [
                                  "USt. (" + p.tax + " %)",
                                  amount.minus(checks[i].net),
                                  own.cost.minus(checks[i].ownNet),
                                ],
                                ["Brutto", amount, own.cost],
                              ] as [string, D, D][]
                            ).map(([label, left, right], index) => {
                              const render = (n: D) =>
                                index
                                  ? money(n)
                                  : qty(n) + " " + unit(m.medium);
                              return (
                                <p key={label}>
                                  {label} · {render(left)} /{" "}
                                  {full &&
                                  (index === 0 ||
                                    index === 4 ||
                                    checks[i].comparableNet)
                                    ? render(right) +
                                      " / " +
                                      render(left.minus(right))
                                    : "nicht vollständig prüfbar"}
                                </p>
                              );
                            })}
                          </details>
                        );
                      })}
                    </>
                  )}
                  <button className="warn" onClick={() => remove(r)}>
                    Abschnitt löschen
                  </button>
                </section>
              );
            })}
          </article>
        );
      })}
    </>
  );
}

export function Plan({
  busy,
  markDate,
  db,
  actions,
}: {
  db: Data;
  busy: boolean;
  markDate: (date: string, payments: Row[], paid: boolean) => void;
  actions: (p: Row) => React.ReactNode;
}) {
  const dates = new Map<string, Row[]>();
  for (const p of db.payments) {
    if (!dates.has(p.date)) dates.set(p.date, []);
    dates.get(p.date)!.push(p);
  }
  if (!dates.size)
    return (
      <article>
        Noch keine Zahlungen. Mit „Abschläge planen“ legst du die monatlichen
        Beträge gemeinsam an.
      </article>
    );
  const open = (p: Row) => p.status === "Geplant" || p.status === "Offen";
  const now = today();
  return (
    <>
      <h3>
        Ausstehend · {money(sum(db.payments.filter(open).map((p) => p.amount)))}
      </h3>
      {[...dates.keys()].sort().map((date) => {
        const parts = dates.get(date)!;
        const remaining = parts.filter(open);
        const payments = parts.filter((p) => p.status !== "Erstattung");
        const partial =
          remaining.length > 0 && remaining.length < payments.length;
        return (
          <article key={date}>
            <div className="row">
              <h3>
                {de(date)}{" "}
                {remaining.length > 0 &&
                  " · " +
                    money(sum(remaining.map((p) => p.amount))) +
                    (date < now ? " überfällig" : " ausstehend")}
              </h3>
              {payments.length > 0 && (
                <label className="payment-check">
                  <input
                    type="checkbox"
                    aria-label={"Alle bezahlt am " + de(date)}
                    disabled={busy}
                    checked={remaining.length === 0}
                    ref={(el) => {
                      if (el) el.indeterminate = partial;
                    }}
                    onChange={(e) => markDate(date, payments, e.target.checked)}
                  />
                  Alle bezahlt
                </label>
              )}
            </div>
            {parts.map((p) => {
              const c = db.contracts.find((c) => c.id === p.contract);
              const m = meterFor(db, p.contract);
              return (
                <div key={p.id} className="title check-line">
                  <div>
                    <strong>
                      {m?.medium} · {money(p.amount)}
                    </strong>
                    <div>
                      <small>
                        {c?.name} · {m?.name} · {p.status}
                      </small>
                    </div>
                    {p.note && <small>{p.note}</small>}
                  </div>
                  {actions(p)}
                </div>
              );
            })}
          </article>
        );
      })}
    </>
  );
}
