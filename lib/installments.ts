import D from "decimal.js";
import type { Data, Row } from "./calc";

export function dueDate(month: string, day: number, offset = 0) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + offset, 0)).getUTCDate();
  return new Date(Date.UTC(y, m + offset - 1, Math.min(last, day)))
    .toISOString()
    .slice(0, 10);
}

export function previewPlan(
  db: Data,
  from: string,
  to: string,
  day: number,
  amounts: Row,
) {
  const plan: { contract: string; date: string; amount: string }[] = [];
  const months: { date: string; total: D }[] = [];
  const result = (error = "") => ({ plan, months, error });
  if (
    ![from, to].every(
      (m) =>
        /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m >= "1900-01" && m <= "2200-12",
    ) ||
    !Number.isInteger(day) ||
    day < 1 ||
    day > 31
  )
    return result(
      "Bitte beide Monate und einen Fälligkeitstag von 1 bis 31 angeben.",
    );
  if (from > to) return result("Der letzte Monat liegt vor dem ersten.");
  const contracts = db.contracts.filter((c) => amounts[c.id]);
  const occupied = new Set(
    db.payments
      .filter((p) => p.status !== "Erstattung")
      .map((p) => p.contract + "/" + p.date),
  );
  for (const c of contracts) {
    if (
      !/^\d{1,12}([.,]\d{1,2})?$/.test(amounts[c.id]) ||
      !new D(amounts[c.id].replace(",", ".")).gt(0)
    )
      return result(
        "Bitte positive Beträge mit höchstens zwei Nachkommastellen eintragen oder das Feld leer lassen.",
      );
  }
  for (let i = 0; ; i++) {
    const date = dueDate(from, day, i);
    if (date.slice(0, 7) > to) break;
    if (i >= 60) return result("Bitte höchstens 60 Monate wählen.");
    let total = new D(0);
    for (const c of contracts) {
      if (c.start > date || (c.end && date > c.end)) continue;
      if (occupied.has(c.id + "/" + date))
        return result(
          "Für " +
            c.name +
            " besteht am " +
            date.split("-").reverse().join(".") +
            " bereits eine Zahlung. Bitte den Zeitraum anpassen.",
        );
      const amount = new D(amounts[c.id].replace(",", "."));
      plan.push({ contract: c.id, date, amount: amount.toFixed(2) });
      total = total.plus(amount);
    }
    months.push({ date, total });
  }
  if (plan.length > 500)
    return result("Bitte höchstens 500 Zahlungen auf einmal anlegen.");
  const skipped = contracts.find((c) => !plan.some((p) => p.contract === c.id));
  return result(
    skipped
      ? "Für " +
          skipped.name +
          " liegt kein Termin in der Vertragslaufzeit. Bitte den Betrag entfernen oder den Zeitraum ändern."
      : "",
  );
}
