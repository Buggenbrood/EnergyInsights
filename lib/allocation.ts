import D from "decimal.js";

// Promilleanteile je Monat nach der Gradtagszahlentabelle für Raumheizung.
// Der Sommeranteil von 40 wird auf Juni bis August verteilt.
const heating = [170, 150, 130, 80, 40, 13, 13, 14, 30, 80, 120, 160];
const ms = 86400000;
function cumulative(day: number) {
  const d = new Date(day * ms),
    year = d.getUTCFullYear(),
    month = d.getUTCMonth();
  const length = (Date.UTC(year, month + 1, 1) - Date.UTC(year, month, 1)) / ms;
  const before = heating.slice(0, month).reduce((a, b) => a + b, 0);
  return new D((year - 2000) * 1000 + before).plus(
    new D(heating[month]).mul(d.getUTCDate() - 1).div(length),
  );
}
export function share(
  from: number,
  to: number,
  lo: number,
  hi: number,
  seasonal: boolean,
) {
  const first = Math.max(from, lo),
    last = Math.min(to, hi);
  if (last <= first) return new D(0);
  if (first === from && last === to) return new D(1);
  return seasonal
    ? cumulative(last)
        .minus(cumulative(first))
        .div(cumulative(to).minus(cumulative(from)))
    : new D(last - first).div(to - from);
}
