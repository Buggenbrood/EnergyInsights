import D from "decimal.js";
export type Row = Record<string, string>;
export type Data = Record<string, Row[]>;
export const day = (s: string) => Math.floor(Date.parse(s) / 86400000);
export const iso = (n: number) =>
  new Date(n * 86400000).toISOString().slice(0, 10);
export function series(db: Data, m: Row) {
  let prev = { date: m.start, value: m.initial };
  return db.readings
    .filter((r) => r.meter == m.id)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => {
      const from = day(prev.date),
        to = day(r.date);
      let diff = new D(r.value).minus(prev.value);
      if (diff.lt(0) && +m.limitValue) diff = diff.plus(m.limitValue);
      if (diff.lt(0) || to <= from) throw Error("Messreihe ungültig");
      prev = r as typeof prev;
      return { from, to, diff, rate: diff.div(to - from), r };
    });
}
export function calculate(
  db: Data,
  m: Row,
  a: string,
  b: string,
  contract?: string,
) {
  const start = day(a),
    end = day(b) + 1;
  let raw = new D(0),
    usage = new D(0),
    fixed = new D(0),
    variable = new D(0),
    covered = 0,
    priced = 0,
    missing = false;
  const spans = series(db, m);
  const overlap = (l: number, h: number) =>
    Math.max(0, Math.min(end, h) - Math.max(start, l));
  for (const s of spans) {
    const n = overlap(s.from, s.to);
    covered += n;
    raw = raw.add(s.rate.mul(n));
  }
  for (const c of db.contracts.filter(
    (c) => c.meter == m.id && (!contract || contract == c.id),
  )) {
    for (const t of db.tariffs.filter((t) => t.contract == c.id)) {
      const lo = Math.max(start, day(t.start)),
        hi = Math.min(end, day(t.end) + 1);
      if (hi <= lo) continue;
      let amount = new D(0),
        known = 0;
      for (const s of spans) {
        const n = Math.max(0, Math.min(s.to, hi) - Math.max(s.from, lo));
        known += n;
        amount = amount.add(s.rate.mul(n));
      }
      priced += known;
      if (known < hi - lo) missing = true;
      if (m.medium === "Gas") amount = amount.mul(t.heat).mul(t.factor);
      usage = usage.add(amount);
      const vat = new D(t.tax).div(100).add(1);
      variable = variable.add(
        amount
          .mul(new D(t.price).add(m.medium === "Wasser" ? t.sewer : 0))
          .mul(vat),
      );
      let units = new D(0);
      for (let i = lo; i < hi;) {
        const d = new Date(i * 86400000),
          y = d.getUTCFullYear(),
          month = d.getUTCMonth();
        const next = Date.UTC(y, month + 1, 1) / 86400000;
        const divisor =
          t.unit === "Tag"
            ? 1
            : t.unit === "Monat"
              ? next - Date.UTC(y, month, 1) / 86400000
              : (Date.UTC(y + 1, 0) - Date.UTC(y, 0)) / 86400000;
        units = units.add(new D(Math.min(next, hi) - i).div(divisor));
        i = next;
      }
      fixed = fixed.add(
        units
          .mul(t.base)
          .add(lo === day(t.start) ? new D(t.fees).minus(t.bonus) : 0)
          .mul(vat),
      );
    }
  }
  const payments = db.payments.filter(
    (p) =>
      p.date >= a &&
      p.date <= b &&
      db.contracts.some(
        (c) =>
          c.meter == m.id &&
          p.contract == c.id &&
          (!contract || contract == c.id),
      ),
  );
  const sum = (plan: boolean) =>
    payments.reduce(
      (v, p) =>
        ["Offen", "Geplant"].includes(p.status) === plan
          ? v.add(new D(p.amount).mul(p.status === "Erstattung" ? -1 : 1))
          : v,
      new D(0),
    );
  return {
    raw,
    usage,
    fixed,
    variable,
    cost: fixed.add(variable),
    paid: sum(false),
    planned: sum(true),
    covered,
    priced,
    missing: missing || priced < covered,
  };
}
