"use client";
import {
  contractWarning,
  forecastPeriod,
  overlaps,
  tariffWarning,
} from "../lib/contracts";
import { ReadingTable } from "./readings";
import { Installments } from "./installments";
import { BillEditor, BillList, Plan } from "./bills";
import { Bill, existing, emptyItem } from "../lib/billing";
import {
  centsToEuro,
  displayPrice,
  duration,
  periodDays,
  priceUnit,
} from "../lib/units";
import { appVersion } from "../lib/version";
import { useState, useEffect, FormEvent } from "react";
import {
  Zap,
  Flame,
  Droplets,
  LayoutDashboard,
  Gauge,
  FileText,
  Wallet,
  Receipt,
  ChartColumn,
  Settings,
  LogOut,
  Menu,
  Plus,
  Activity,
  Bell,
  TrendingUp,
  X,
  House,
} from "lucide-react";
import { calculate, day, iso, series, Data, Row } from "../lib/calc";
import { contractLabel, media, labels, Fields, fields, today } from "./forms";
import D from "decimal.js";
const pages = [
  "Dashboard",
  ...media,
  "Zähler",
  "Verträge und Tarife",
  "Abschlagszahlungen",
  "Abrechnungen",
  "Statistiken",
  "Prognosen",
  "Benachrichtigungen",
  "Einstellungen",
  "Dokumente",
];
const icons = [
  LayoutDashboard,
  Zap,
  Flame,
  Droplets,
  Gauge,
  FileText,
  Wallet,
  Receipt,
  ChartColumn,
  TrendingUp,
  Bell,
  Settings,
  FileText,
];
const fmt = (n: D.Value, d = 2) =>
  new D(n).toNumber().toLocaleString("de-DE", {
    maximumFractionDigits: d,
    minimumFractionDigits: d === 2 ? 2 : 0,
  });
const eur = (n: D.Value) => fmt(n) + " €",
  de = (s: string) => s.split("-").reverse().join(".");
const unit = (m: Row) => (m.medium === "Strom" ? "kWh" : "m³");
const sum = (values: D[]) => values.reduce((a, b) => a.add(b), new D(0));
type State = { home: Row; setup: boolean; login: boolean; db: Data };
export default function App() {
  const [state, set] = useState<State>(),
    [error, fail] = useState(""),
    [page, go] = useState(0),
    [form, show] = useState(""),
    [initial, init] = useState<Row>({}),
    [selected, select] = useState(""),
    [step, next] = useState(0),
    [busy, wait] = useState(false),
    [menu, toggle] = useState(false),
    [toast, tell] = useState(""),
    [filter, filterBy] = useState(""),
    [mid, choose] = useState(""),
    [theme, mode] = useState("System");
  const [release, report] = useState("");
  const [query, search] = useState("");
  const [conflict, setConflict] = useState("");
  const [draft, setDraft] = useState<Bill>({ number: "", items: [], plan: [] });
  const now = today(),
    year = now.slice(0, 4);
  const [a, from] = useState(year + "-01-01"),
    [b, to] = useState(now);
  async function load() {
    const res = await fetch("/api", { cache: "no-store" });
    const { home, setup, login, ...db } = await res.json();
    for (const rows of Object.values(db as Data))
      for (const r of rows) for (const k in r) r[k] = String(r[k] ?? "");
    set({ home, setup, login, db });
  }
  useEffect(() => {
    load().catch(() => fail("Datenbank nicht erreichbar"));
    mode(localStorage.theme || "System");
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  function tariffConflict(row: Row) {
    return tariffWarning(
      (state?.db.tariffs ?? []).map((t) => ({
        id: t.id,
        contract: t.contract,
        start: t.start,
        end: t.end,
      })),
      { id: row.id, contract: row.contract, start: row.start, end: row.end },
    );
  }
  function edit(k = "", r: Row = {}) {
    init(r);
    setConflict(k === "tariffs" ? tariffConflict(r) : "");
    select(r.contract || "");
    show(k);
    fail("");
  }
  async function post(
    action: string,
    data: unknown = {},
    key = form,
    row = initial.id,
    password?: string,
  ) {
    wait(true);
    fail("");
    try {
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, data, key, row, password }),
      });
      if (!res.ok) throw Error((await res.json()).error);
      await load();
      edit();
      next(0);
      tell(
        action === "changePassword"
          ? "Passwort geändert. Bitte erneut anmelden."
          : "Gespeichert",
      );
      setTimeout(() => tell(""), 2500);
      if (action === "logout" || action === "changePassword") {
        go(0);
        choose("");
        filterBy("");
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "Speichern fehlgeschlagen");
    } finally {
      wait(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (conflict) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (form === "tariffs" && typeof data.priceCents === "string") {
      data.price = centsToEuro(data.priceCents);
      delete data.priceCents;
    }
    if (form === "changePassword") {
      if (data.newPassword !== data.repeatPassword)
        return fail("Die neuen Passwörter stimmen nicht überein.");
      return void post(
        "changePassword",
        { newPassword: data.newPassword },
        form,
        undefined,
        String(data.password),
      );
    }
    const password = String(data.password);
    delete data.password;
    post(
      state?.setup
        ? "setup"
        : state?.login
          ? "login"
          : form === "home"
            ? "home"
            : "save",
      data,
      form,
      initial.id,
      password,
    );
  }
  if (!state)
    return (
      <main>
        <article>{error || "Haushalt wird geladen …"}</article>
      </main>
    );
  const { setup, login, db, home } = state;
  if (setup || login)
    return (
      <div className="entry">
        <article>
          <div className="brand">
            <Activity /> EnergyMonitor
          </div>
          <small>
            {setup
              ? "Einrichtung · Schritt " + (step + 1) + " von 2"
              : "Privater Zugang"}
          </small>
          <h1>
            {login
              ? "Willkommen zurück"
              : step
                ? "Zugang sichern"
                : "Dein Haushalt"}
          </h1>
          {login && toast && <p role="status">{toast}</p>}
          <form onSubmit={submit}>
            {setup && (
              <div hidden={!!step}>
                <Fields
                  db={db}
                  k="home"
                  initial={{}}
                  selected=""
                  select={select}
                />
                <p>
                  Euro · Europe/Berlin · Zähler und Verträge kannst du
                  anschließend im Dashboard ergänzen.
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    if (e.currentTarget.form?.reportValidity()) next(1);
                  }}
                >
                  Weiter →
                </button>
              </div>
            )}
            {(step === 1 || login) && (
              <>
                <label>
                  Passwort · mindestens 12 Zeichen
                  <input
                    type="password"
                    autoComplete={login ? "current-password" : "new-password"}
                    name="password"
                    minLength={12}
                    maxLength={256}
                    required
                  />
                </label>
                <div className="row">
                  {setup && (
                    <button
                      type="button"
                      className="soft"
                      onClick={() => next(0)}
                    >
                      Zurück
                    </button>
                  )}
                  <button disabled={busy}>
                    {login ? "Anmelden" : "Einrichtung abschließen"}
                  </button>
                </div>
              </>
            )}
            <strong role="alert">{error}</strong>
          </form>
        </article>
      </div>
    );
  const medium = page >= 1 && page <= 3 ? pages[page] : filter;
  const meters = db.meters.filter(
    (m) => (!medium || m.medium === medium) && (!mid || m.id === mid),
  );
  const main = meters.filter((m) => mid || m.role === "Hauptzähler");
  const daysSelected = periodDays(a, b);
  const valid =
    a &&
    b &&
    a <= b &&
    daysSelected <= 3660 &&
    a >= "1900-01-01" &&
    b <= "2200-12-31";
  const totals = (x: string, y: string) =>
    main.map((m) => calculate(db, m, x, y));
  const current = valid ? totals(a, b) : [];
  const cost = sum(current.map((t) => t.cost)),
    paid = sum(current.map((t) => t.paid));
  const annual = sum(totals(year + "-01-01", now).map((t) => t.cost));
  const latest = (m: Row) =>
    db.readings.find((r) => r.meter === m.id) || {
      date: m.start,
      value: m.initial,
    };
  const due = (m: Row) => iso(day(latest(m).date) + Number(m.interval));
  const alerts = db.meters
    .filter((m) => m.status === "Aktiv" && due(m) <= now)
    .map((m) => m.name + " · Ablesung fällig seit " + de(due(m)));
  for (const c of db.contracts)
    if (c.end && c.end >= now && day(c.end) - day(now) <= 30)
      alerts.push(c.name + " endet am " + de(c.end));
  if (+home.budget && annual.gt(home.budget) && !mid && !medium)
    alerts.push("Jahresbudget überschritten");
  function add(k: string, r: Row = {}) {
    return (
      <button onClick={() => edit(k, r)}>
        <Plus size={17} />
        {labels[k]}
      </button>
    );
  }
  function actions(k: string, r: Row) {
    return (
      <div className="row">
        {k === "payments" && r.status !== "Erstattung" && (
          <label className="payment-check">
            <input
              type="checkbox"
              disabled={busy}
              checked={r.status === "Bezahlt"}
              onChange={() =>
                post("paymentStatus", { status: r.status }, k, r.id)
              }
            />{" "}
            Bezahlt
          </label>
        )}
        <button className="soft" onClick={() => edit(k, r)}>
          {k === "tariffs" ? "Tarif korrigieren" : "Bearbeiten"}
        </button>
        <button
          className="warn"
          disabled={busy}
          onClick={() =>
            confirm(labels[k] + " wirklich löschen?") &&
            post("delete", {}, k, r.id)
          }
        >
          Löschen
        </button>
      </div>
    );
  }
  function corrections(id: string, medium: string) {
    const changes = db.corrections.flatMap((entry) => {
      const { old, new: revised } = JSON.parse(entry.record);
      if (String(old.id) !== id) return [];
      const display = (key: string, value: string | null) =>
        !value
          ? "ohne eigenes Enddatum"
          : key === "start" || key === "end"
            ? de(value)
            : (key === "price" ? displayPrice(value, medium) : value).replace(
                ".",
                ",",
              );
      return (
        <section key={entry.id}>
          <small>
            {new Date(entry.stamp.replace(" ", "T") + "Z").toLocaleString(
              "de-DE",
              { timeZone: "Europe/Berlin" },
            )}
          </small>
          {fields.tariffs.map(([key, title]) =>
            old[key] !== revised[key] && key !== "contract" ? (
              <p key={key}>
                {title}
                {key === "price" && " (" + priceUnit(medium) + ")"} ·{" "}
                {display(key, old[key])} → {display(key, revised[key])}
              </p>
            ) : null,
          )}
        </section>
      );
    });
    return (
      changes.length > 0 && (
        <details>
          <summary>Korrekturen ({changes.length})</summary>
          {changes}
        </details>
      )
    );
  }
  function list(k: string) {
    return db[k].map((r) => {
      const c = db.contracts.find((c) => c.id === r.contract),
        m = db.meters.find((m) => m.id === (c?.meter || r.meter));
      const effectiveEnd = r.end || (k === "tariffs" ? c?.end : "");
      return (
        <article key={r.id}>
          <h3>
            {r.name || c?.name} ·{" "}
            {r.date
              ? de(r.date)
              : effectiveEnd
                ? de(r.start) +
                  " – " +
                  de(effectiveEnd) +
                  (!r.end ? " (Vertragsende)" : "")
                : "ab " + de(r.start) + " · unbefristet"}
          </h3>
          {r.start && effectiveEnd && (
            <small>{duration(periodDays(r.start, effectiveEnd))}</small>
          )}
          {k === "contracts" ? (
            <>
              <p>
                {m?.name} · {r.provider}
              </p>
              {r.customerNumber && <p>Kundennummer · {r.customerNumber}</p>}
              {r.number && <p>Vertragsnummer · {r.number}</p>}
            </>
          ) : (
            <p>
              {m?.name} · {r.status || "Tarif"} {r.note}
            </p>
          )}
          {k === "contracts" &&
            add("tariffs", { contract: r.id, start: r.start })}
          {k === "tariffs" && (
            <p>
              {displayPrice(r.price, m!.medium).replace(".", ",")}{" "}
              {priceUnit(m!.medium)} + {eur(r.base)} je {r.unit} · zusätzlich{" "}
              {r.tax} % USt. · Gebühren {eur(r.fees)} · Bonus {eur(r.bonus)}{" "}
              {m?.medium === "Gas" && " · " + r.heat + " × " + r.factor}
              {m?.medium === "Wasser" && " · Abwasser " + eur(r.sewer) + "/m³"}
            </p>
          )}

          {actions(k, r)}
          {k === "tariffs" && corrections(r.id, m!.medium)}
        </article>
      );
    });
  }
  const months: {
    x: string;
    cost: D;
    paid: D;
    values: ReturnType<typeof totals>;
  }[] = [];
  if (valid)
    for (let x = a; x <= b;) {
      const next = iso(day(x.slice(0, 7) + "-01") + 32).slice(0, 7) + "-01";
      const y = next > b ? b : iso(day(next) - 1);
      const values = totals(x, y);
      months.push({
        x,
        cost: sum(values.map((v) => v.cost)),
        paid: sum(values.map((v) => v.paid)),
        values,
      });
      x = next;
    }
  const max = Math.max(1, ...months.flatMap((v) => [+v.cost, +v.paid]));
  const shared = page <= 3 || page === 8;
  return (
    <div className={menu ? "shell flip" : "shell"}>
      <aside>
        <div className="brand">
          <Activity />
          EnergyMonitor
        </div>
        {pages.map((p, i) => {
          const Icon = icons[i];
          return (
            <button
              key={i}
              className={page === i ? "active" : ""}
              onClick={() => {
                go(i);
                filterBy("");
                choose("");
                toggle(false);
                fail("");
              }}
            >
              <Icon size={18} />
              {p}
              {i === 10 && alerts.length > 0 && <b>{alerts.length}</b>}
            </button>
          );
        })}
        <button onClick={() => post("logout")}>
          <LogOut size={18} />
          Abmelden
        </button>
      </aside>
      <main>
        <header>
          <button
            aria-label="Menü"
            className="soft"
            onClick={() => toggle(!menu)}
          >
            <Menu size={19} />
          </button>
          <House size={16} />
          {home.name}
        </header>
        <div className="title">
          <h1>{pages[page]}</h1>
          {page <= 4 &&
            add(
              db.meters.length ? "readings" : "meters",
              mid ? { meter: mid } : medium ? { medium } : {},
            )}
        </div>
        {!form && <strong role="alert">{error}</strong>}
        {(shared || page === 4) && (
          <div className="row filters">
            {(page === 0 || page >= 4) && (
              <select
                aria-label="Medium"
                value={filter}
                onChange={(e) => {
                  filterBy(e.target.value);
                  choose("");
                }}
              >
                <option value="">Alle Medien</option>
                {media.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            )}
            <select
              aria-label="Zähler"
              value={mid}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Alle Zähler</option>
              {db.meters
                .filter((m) => !medium || medium === m.medium)
                .map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
            {shared && (
              <>
                <label>
                  Von
                  <input
                    type="date"
                    value={a}
                    onChange={(e) => from(e.target.value)}
                  />
                </label>
                <label>
                  Bis
                  <input
                    type="date"
                    value={b}
                    onChange={(e) => to(e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
        )}
        {shared && valid && (
          <div className="period-count" role="status">
            Betrachteter Zeitraum · <b>{duration(daysSelected)}</b>
          </div>
        )}
        {shared &&
          (!valid ? (
            <article>
              Bitte einen gültigen Zeitraum bis zehn Jahre wählen.
            </article>
          ) : !meters.length ? (
            <article>
              <h2>Deine erste Messreihe</h2>
              <p>
                Lege einen Zähler mit Anfangsstand an. Mit der nächsten Ablesung
                wird der Verbrauch sichtbar.
              </p>
              {add("meters", medium ? { medium } : {})}
            </article>
          ) : (
            <>
              <div className="grid">
                {[
                  ["Kosten im Zeitraum", eur(cost)],
                  ["Geleistete Abschläge", eur(paid)],
                  [
                    "Geplante und offene Beträge",
                    eur(sum(current.map((t) => t.planned))),
                  ],
                ].map(([s, n]) => (
                  <article key={s}>
                    <small>{s}</small>
                    <h2>{n}</h2>
                  </article>
                ))}
              </div>
              <p>
                Tageswerte zwischen Ablesungen sind rechnerisch verteilt.{" "}
                {mid ? "Einzelzähler." : "Nur Hauptzähler."}{" "}
                {current.some((v) => v.missing || v.covered < daysSelected) && (
                  <strong>Mess- oder Tariflücken · Teilsummen</strong>
                )}
              </p>
              <div className="grid">
                {media.map((s, i) => {
                  const Icon = icons[i + 1],
                    values = current.filter((_, j) => main[j].medium === s);
                  return values.length ? (
                    <article key={s} className={"m" + i}>
                      <h3>
                        <Icon size={20} />
                        {s}
                      </h3>
                      <h2>
                        {fmt(sum(values.map((v) => v.raw)), 3)}{" "}
                        {i ? "m³" : "kWh"}
                      </h2>
                      <p>
                        {eur(sum(values.map((v) => v.cost)))}{" "}
                        {i === 1 &&
                          " · " +
                            fmt(sum(values.map((v) => v.usage))) +
                            " kWh tarifiert"}
                      </p>
                    </article>
                  ) : null;
                })}
              </div>
              {page >= 1 && page <= 3 && (
                <ReadingTable db={db} meters={meters} start={a} end={b} />
              )}
              <article>
                <h3>Kosten und Abschläge</h3>
                <p>◆ Kosten　▨ Zahlungen · je Monat</p>
                {months.map((v) => (
                  <div className="bar" key={v.x}>
                    <small>
                      {v.x.slice(5, 7)}/{v.x.slice(0, 4)}
                    </small>
                    <div>
                      <i
                        title={eur(v.cost)}
                        style={{
                          width: Math.max(0, +v.cost / max) * 100 + "%",
                        }}
                      />
                      <i
                        title={eur(v.paid)}
                        style={{
                          width: Math.max(0, +v.paid / max) * 100 + "%",
                        }}
                      />
                    </div>
                    <small>
                      {eur(v.cost)} / {eur(v.paid)}
                    </small>
                  </div>
                ))}
              </article>
              {main.map((m, i) => {
                const v = current[i];
                return (
                  <article key={m.id}>
                    <h3>{m.name}</h3>
                    <p>
                      {v.seasonal
                        ? "Saisonale Gasverteilung"
                        : "Lineare Verteilung"}{" "}
                      ·{" "}
                      {v.estimated
                        ? "Mit geschätzten Ständen"
                        : "Keine als geschätzt markierten Stände"}{" "}
                      · {duration(v.covered)} erfasst · {duration(v.priced)}{" "}
                      tarifiert · Verbrauchskosten {eur(v.variable)} · Fixkosten
                      inkl. Boni {eur(v.fixed)}
                    </p>
                    {!!v.covered && (
                      <p>
                        Ø {fmt(v.raw.div(v.covered), 3)} {unit(m)}/Tag ·{" "}
                        {fmt(v.raw.div(home.people))} {unit(m)}/Person ·{" "}
                        {fmt(v.raw.div(home.area))} {unit(m)}/m²
                      </p>
                    )}
                    {page === 8 &&
                      months.map((r) => (
                        <p key={r.x}>
                          {de(r.x)} · {fmt(r.values[i].raw, 3)} {unit(m)} ·{" "}
                          {eur(r.values[i].cost)}
                        </p>
                      ))}
                  </article>
                );
              })}
              {!mid && !medium && +home.budget > 0 && (
                <article>
                  <h3>Jahresbudget {year}</h3>
                  <progress max={home.budget} value={Math.max(0, +annual)} />
                  <p>{eur(new D(home.budget).minus(annual))} verbleibend</p>
                </article>
              )}
            </>
          ))}
        {page === 4 && (
          <>
            {add("meters")}
            {meters.map((m) => (
              <article key={m.id}>
                <h2>{m.name}</h2>
                <p>
                  {m.medium} · Nr. {m.number} · {m.role} · {m.status} · {m.note}
                </p>
                <p>
                  Faktor {m.multiplier} ·{" "}
                  {m.medium === "Gas" && m.allocation + " · "}Beginn{" "}
                  {de(m.start)} bei {m.initial} {unit(m)} · Fällig {de(due(m))}
                </p>
                {actions("meters", m)}
                {add("readings", { meter: m.id })}
                {series(db, m)
                  .reverse()
                  .map(({ r, diff, rate }) => (
                    <section key={r.id}>
                      <b>
                        {de(r.date)} · {fmt(r.value, 5)} {unit(m)}
                      </b>
                      <p>
                        {r.kind} · +{fmt(diff, 4)} · Ø {fmt(rate, 4)}/Tag ·{" "}
                        {r.note}
                      </p>
                      {actions("readings", r)}
                    </section>
                  ))}
              </article>
            ))}
          </>
        )}
        {page === 5 && (
          <>
            {db.meters.length ? (
              add("contracts")
            ) : (
              <article>Lege zuerst einen Zähler an.</article>
            )}
            {list("contracts")}
            <h2>Tarifhistorie</h2>
            {list("tariffs")}
          </>
        )}
        {(page === 6 || page === 7) &&
          (!db.contracts.length ? (
            <article>Lege zuerst einen Vertrag an.</article>
          ) : (
            <>
              {page === 6 ? (
                <>
                  <div className="row">
                    <button onClick={() => edit("monthly")}>
                      Abschläge planen
                    </button>
                    {add("payments")}
                    <button
                      onClick={() => {
                        setDraft({
                          number: "",
                          items: [],
                          plan: [{ date: today(), amount: "", contract: "" }],
                        });
                        edit("schedule");
                      }}
                    >
                      Zahlungsplan anlegen
                    </button>
                  </div>
                  <Plan
                    db={db}
                    busy={busy}
                    markDate={(date, payments, paid) =>
                      post("paymentDateStatus", {
                        date,
                        paid,
                        payments: payments.map(({ id, status }) => ({
                          id,
                          status,
                        })),
                      })
                    }
                    actions={(r) => actions("payments", r)}
                  />
                </>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setDraft({ number: "", items: [emptyItem()], plan: [] });
                      edit("bill");
                    }}
                  >
                    Abrechnung erfassen oder PDF einlesen
                  </button>
                  <p>
                    Abschnitte mit gleichem Versorger und gleicher
                    Rechnungsnummer bilden eine gemeinsame Abrechnung.
                  </p>
                  <BillList
                    db={db}
                    edit={(rows) => {
                      setDraft(existing(db, rows));
                      edit("bill", rows[0]);
                    }}
                    remove={(r) => {
                      if (
                        confirm(
                          "Diesen Rechnungsabschnitt mit allen Positionen löschen? Zahlungen bleiben erhalten.",
                        )
                      )
                        post("delete", {}, "invoices", r.id);
                    }}
                  />
                </>
              )}
            </>
          ))}
        {page === 9 && (
          <>
            <p>
              Lineare Hochrechnung bis Vertragsende. Bei unbefristeten Verträgen
              gilt das laufende Kalenderjahr ab Jahresbeginn oder späterem
              Vertragsbeginn. Nur vollständig tarifierte Messintervalle im
              betrachteten Zeitraum. Kosten je erfasstem Tag bleiben konstant,
              inklusive einmaliger Posten. Preiswechsel und Saisonalität können
              das Ergebnis stark verändern.
            </p>
            {!db.contracts.length && (
              <article>Für eine Prognose wird ein Vertrag benötigt.</article>
            )}
            {db.contracts
              .filter((c) =>
                overlaps(
                  { start: c.start, end: c.end },
                  { start: now, end: now },
                ),
              )
              .map((c) => {
                const m = db.meters.find((m) => m.id === c.meter)!;
                const { start, end } = forecastPeriod(
                  { start: c.start, end: c.end },
                  now,
                );
                const v = calculate(db, m, start, end, c.id),
                  days = periodDays(start, end);
                const n = day(latest(m).date) - day(start);
                return (
                  <article key={c.id}>
                    <h3>
                      {c.name} · {de(start)} – {de(end)} · {duration(days)}
                    </h3>
                    {n <= 0 || v.priced !== n ? (
                      <p>Keine vollständige Datenbasis</p>
                    ) : (
                      [0.85, 1, 1.15].map((f) => {
                        const elapsed = calculate(
                          db,
                          m,
                          start,
                          iso(day(start) + n - 1),
                          c.id,
                        );
                        const cost = elapsed.cost.add(
                            elapsed.variable
                              .mul(f)
                              .add(elapsed.fixed)
                              .mul(days - n)
                              .div(n),
                          ),
                          balance = v.paid.add(v.planned).minus(cost);
                        return (
                          <section key={f}>
                            {f === 1
                              ? "Erwartet"
                              : f < 1
                                ? "Restverbrauch −15 %"
                                : "Restverbrauch +15 %"}{" "}
                            · {eur(cost)}{" "}
                            <b
                              className={
                                balance.lt(0) ? "negative" : "positive"
                              }
                            >
                              {balance.lt(0) ? "Nachzahlung" : "Guthaben"}{" "}
                              {eur(balance.abs())}
                            </b>
                            <p>
                              {n} Messtage · Zahlungen inkl. Plan{" "}
                              {eur(v.paid.add(v.planned))} · Monatsmittel{" "}
                              {eur(cost.mul(365).div(days * 12))}
                            </p>
                          </section>
                        );
                      })
                    )}
                  </article>
                );
              })}
          </>
        )}
        {page === 10 &&
          (alerts.length ? (
            alerts.map((s, i) => <article key={i}>{s}</article>)
          ) : (
            <article>
              Keine fälligen Ablesungen oder kurzfristigen Vertragsenden.
            </article>
          ))}
        {page === 11 && (
          <>
            <article>
              <h3>{home.name}</h3>
              <p>
                {home.people} Personen · {home.area} m² · EUR · Europe/Berlin
              </p>
              <button onClick={() => edit("home", home)}>
                Haushalt bearbeiten
              </button>
              <label>
                Darstellung
                <select
                  value={theme}
                  onChange={(e) => {
                    mode(e.target.value);
                    localStorage.theme = e.target.value;
                  }}
                >
                  {["System", "Hell", "Dunkel"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            </article>
            <article>
              <h3>Sicherheit</h3>
              <button onClick={() => edit("changePassword")}>
                Passwort ändern
              </button>
            </article>
            <article>
              <h3>Datenaustausch</h3>
              <a href="/api" download="haushalt.json">
                Haushaltsdaten als JSON herunterladen
              </a>
              <label>
                Ablesungen importieren · JSON-Liste (max. 500)
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const rows = JSON.parse(await f.text());
                      if (confirm(rows.length + " Ablesungen importieren?"))
                        post("import", rows);
                    } catch {
                      fail("Ungültige JSON-Datei");
                    }
                  }}
                />
              </label>
            </article>
            <article>
              <h3>EnergyMonitor {appVersion} · SQLite Schema 3</h3>
              <p>
                {db.meters.length} Zähler · {db.readings.length} Ablesungen ·{" "}
                {db.contracts.length} Verträge
              </p>
              <button
                onClick={async () => {
                  report("Prüfung läuft …");
                  try {
                    const res = await fetch("/api?release");
                    report(
                      (await res.json()).message || "Prüfung fehlgeschlagen",
                    );
                  } catch {
                    report("GitHub nicht erreichbar");
                  }
                }}
              >
                GitHub Releases prüfen
              </button>
              <p>{release}</p>
              <details>
                <summary>Letzte Änderungen an Ablesungen (UTC)</summary>
                {db.history.map((r) => (
                  <p key={r.id}>
                    {r.stamp} · {r.action} · {r.record}
                  </p>
                ))}
              </details>
            </article>
          </>
        )}
        {page === 12 && (
          <>
            <article>
              <h3>Lokale Ablage</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget),
                    file = f.get("file") as File;
                  if (file.size > 5242880) return fail("Maximal 5 MiB");
                  const reader = new FileReader();
                  reader.onload = () =>
                    post("upload", {
                      name: file.name,
                      body: String(reader.result).split(",")[1],
                      category: f.get("category"),
                      meter: f.get("meter") || null,
                      contract: f.get("contract") || null,
                      invoice: f.get("invoice") || null,
                    });
                  reader.readAsDataURL(file);
                }}
              >
                <label>
                  PDF, JPEG oder PNG · max. 5 MiB
                  <input
                    name="file"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    required
                  />
                </label>
                <label>
                  Kategorie
                  <input name="category" required />
                </label>
                <div className="fields">
                  {["meter", "contract", "invoice"].map((k) => (
                    <label key={k}>
                      {labels[k + "s"]}
                      <select name={k}>
                        <option value="">Ohne Zuordnung</option>
                        {db[k + "s"].map((r) => (
                          <option key={r.id} value={r.id}>
                            {k === "contract"
                              ? contractLabel(r)
                              : [r.name, r.number].filter(Boolean).join(" · ")}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <button disabled={busy}>Hochladen</button>
              </form>
            </article>
            <label>
              Suche nach Dateiname oder Kategorie
              <input value={query} onChange={(e) => search(e.target.value)} />
            </label>
            {db.documents
              .filter((r) =>
                (r.name + " " + r.category)
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .map((r) => (
                <article key={r.id}>
                  <a href={"/api?document=" + r.id}>{r.name}</a>
                  <p>
                    {r.category} · {r.stamp} UTC{" "}
                    {["meter", "contract", "invoice"]
                      .map((k) => {
                        const linked = db[k + "s"].find((v) => v.id === r[k]);
                        return k === "contract" && linked
                          ? contractLabel(linked)
                          : linked?.number;
                      })
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <button
                    className="warn"
                    onClick={() =>
                      confirm("Datei löschen?") &&
                      post("removeFile", {}, "", r.id)
                    }
                  >
                    Löschen
                  </button>
                </article>
              ))}
          </>
        )}
      </main>
      {form && (
        <dialog
          className={
            form === "bill" || form === "schedule" ? "bill-dialog" : ""
          }
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => edit()}
        >
          <div className="title">
            <h2>
              {form === "changePassword"
                ? "Passwort ändern"
                : form === "monthly"
                  ? "Abschläge planen"
                  : form === "bill"
                    ? initial.id
                      ? "Rechnung bearbeiten"
                      : "Jahresabrechnung"
                    : form === "schedule"
                      ? "Zahlungsplan anlegen"
                      : form === "tariffs" && initial.id
                        ? "Tarif korrigieren"
                        : labels[form] +
                          (initial.id ? " bearbeiten" : " erfassen")}
            </h2>
            <button
              className="soft"
              aria-label="Schließen"
              onClick={() => edit()}
            >
              <X size={18} />
            </button>
          </div>
          {form === "changePassword" ? (
            <form onSubmit={submit}>
              <label>
                Bisheriges Passwort
                <input
                  name="password"
                  type="password"
                  required
                  minLength={12}
                  maxLength={256}
                  autoComplete="current-password"
                />
              </label>
              <label>
                Neues Passwort · 12 bis 256 Zeichen
                <input
                  name="newPassword"
                  type="password"
                  required
                  minLength={12}
                  maxLength={256}
                  autoComplete="new-password"
                />
              </label>
              <label>
                Neues Passwort wiederholen
                <input
                  name="repeatPassword"
                  type="password"
                  required
                  minLength={12}
                  maxLength={256}
                  autoComplete="new-password"
                />
              </label>
              <p>
                Alle Geräte werden abgemeldet. Melde dich anschließend mit dem
                neuen Passwort an.
              </p>
              <strong role="alert">{error}</strong>
              <button disabled={busy}>Passwort speichern</button>
            </form>
          ) : form === "monthly" ? (
            <Installments
              db={db}
              error={error}
              busy={busy}
              save={(plan) => post("monthly", { plan, items: [], number: "" })}
            />
          ) : form === "bill" || form === "schedule" ? (
            <BillEditor
              db={db}
              initial={draft}
              planOnly={form === "schedule"}
              busy={busy}
              error={error}
              save={(data) => post(form, data)}
            />
          ) : (
            <form
              onSubmit={submit}
              onChange={(e) => {
                if (form !== "contracts" && form !== "tariffs") return;
                const values = new FormData(e.currentTarget);
                if (form === "tariffs") {
                  setConflict(
                    tariffConflict({
                      id: initial.id,
                      contract: String(values.get("contract") || ""),
                      start: String(values.get("start") || ""),
                      end: String(values.get("end") || ""),
                    }),
                  );
                  fail("");
                  return;
                }
                setConflict(
                  contractWarning(
                    db.contracts.map((c) => ({
                      id: c.id,
                      meter: c.meter,
                      start: c.start,
                      end: c.end,
                      name: c.name,
                      provider: c.provider,
                    })),
                    {
                      id: initial.id,
                      meter: String(values.get("meter") || ""),
                      start: String(values.get("start") || ""),
                      end: String(values.get("end") || ""),
                    },
                  ),
                );
                fail("");
              }}
            >
              {form === "contracts" && (
                <p>
                  Ohne Enddatum läuft der Vertrag unbefristet. Bei einem
                  Tarifwechsel kannst du im selben Vertrag eine neue
                  Tarifversion anlegen.
                </p>
              )}
              {form === "meters" && (
                <p>
                  Faktor 1 übernimmt die Zählerdifferenz unverändert. Änderungen
                  gelten rückwirkend. Für Heizgas verteilt „Saisonal“ die
                  Differenz nach Monatsgewichten mit höherem Winteranteil.
                </p>
              )}
              {form === "tariffs" && (
                <p>
                  Ohne eigenes Enddatum gilt der Tarif bis zum Vertragsende. Bei
                  einem unbefristeten Vertrag bleibt er offen.
                </p>
              )}
              {form === "tariffs" && initial.id && (
                <p>
                  Die Korrektur gilt rückwirkend für den gesamten Tarifzeitraum.
                  Bei einer Preisänderung ab einem Stichtag den bisherigen
                  Zeitraum beenden und eine neue Tarifversion anlegen.
                </p>
              )}
              <Fields
                db={db}
                initial={initial}
                k={form}
                selected={selected}
                select={select}
              />
              <strong role="alert">{conflict || error}</strong>
              <button disabled={busy || !!conflict}>Speichern</button>
            </form>
          )}
        </dialog>
      )}
      {toast && <output>{toast}</output>}
    </div>
  );
}
