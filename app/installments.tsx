import { useState } from "react";
import { Zap, Droplet, Flame } from "lucide-react";
import type { Data, Row } from "../lib/calc";
import { dueDate, previewPlan } from "../lib/installments";
import { contractLabel, today } from "./forms";

const media = [
  ["Strom", Zap, "#ce9700"],
  ["Wasser", Droplet, "#2484db"],
  ["Gas", Flame, "#eb7620"],
] as const;
const money = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});
export function Installments({
  db,
  busy,
  error,
  save,
}: {
  db: Data;
  busy: boolean;
  error: string;
  save: (plan: ReturnType<typeof previewPlan>["plan"]) => void;
}) {
  const [from, start] = useState(today().slice(0, 7)),
    [to, end] = useState(dueDate(from, 1, 11).slice(0, 7)),
    [day, setDay] = useState("1"),
    [amounts, setAmounts] = useState<Row>({});
  const {
    plan,
    months,
    error: issue,
  } = previewPlan(db, from, to, +day, amounts);
  const totals = months.map((m) => m.total).sort((a, b) => a.cmp(b));
  const low = totals[0],
    high = totals.at(-1);
  const valid = !issue && plan.length > 0;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !busy) save(plan);
      }}
    >
      <div className="plan-dates">
        <label>
          Erster Monat
          <input
            type="month"
            required
            value={from}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          Letzter Monat
          <input
            type="month"
            required
            value={to}
            onChange={(e) => end(e.target.value)}
          />
        </label>
        <label>
          Fälligkeitstag
          <input
            type="number"
            min="1"
            max="31"
            required
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
      </div>
      <p>
        Nur Beträge für gewünschte Verträge eintragen. In kurzen Monaten gilt
        spätestens der Monatsletzte. Es zählen nur Termine innerhalb der
        Vertragslaufzeit.
      </p>
      {media.map(([medium, Icon, color]) => {
        const contracts = db.contracts.filter(
          (c) =>
            db.meters.some((m) => m.id === c.meter && m.medium === medium) &&
            (amounts[c.id] ||
              ((!to || c.start.slice(0, 7) <= to) &&
                (!from || !c.end || c.end.slice(0, 7) >= from))),
        );
        return contracts.length ? (
          contracts.map((c) => (
            <label key={c.id} className="plan-amount">
              <Icon color={color} size={20} aria-hidden />
              <span>
                {medium}
                <small>
                  {contractLabel(c)} ·{" "}
                  {db.meters.find((m) => m.id === c.meter)?.name}
                </small>
              </span>
              <input
                inputMode="decimal"
                placeholder="0,00"
                maxLength={15}
                value={amounts[c.id] || ""}
                onChange={(e) =>
                  setAmounts({ ...amounts, [c.id]: e.target.value })
                }
              />{" "}
              €
            </label>
          ))
        ) : (
          <div className="plan-amount" key={medium}>
            <Icon color={color} size={20} aria-hidden />
            <span>{medium}</span>
            <small>Kein Vertrag im Zeitraum</small>
          </div>
        );
      })}
      <div className="plan-total" aria-live="polite">
        <strong>
          {issue
            ? "—"
            : low && high && !low.eq(high)
              ? money.format(low.toNumber()) +
                " – " +
                money.format(high.toNumber())
              : money.format(low?.toNumber() ?? 0)}
        </strong>
        <small>Abschlag pro Monat</small>
      </div>
      {valid && (
        <details className="check-line">
          <summary>{plan.length} Zahlungen · Termine anzeigen</summary>
          {months.map((m) => (
            <p key={m.date}>
              {m.date.split("-").reverse().join(".")} ·{" "}
              {money.format(m.total.toNumber())}
            </p>
          ))}
        </details>
      )}
      <div role="alert">{issue || error}</div>
      <button disabled={busy || !valid}>Abschläge anlegen</button>
    </form>
  );
}
