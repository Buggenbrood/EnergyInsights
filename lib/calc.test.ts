import { test, expect } from "vitest";
import { calculate, series } from "./calc";
const m = { id: "1", start: "2024-02-01", initial: "100", medium: "Strom" };
const t = {
  contract: "1",
  start: m.start,
  end: "2024-02-29",
  base: "29",
  price: "0.3",
  tax: "0",
  unit: "Monat",
  heat: "10",
  factor: "0.95",
  sewer: "2",
  fees: "0",
  bonus: "0",
};
const db = {
  readings: [{ meter: "1", date: "2024-03-01", value: "129" }],
  contracts: [{ meter: "1", id: "1" }],
  payments: [],
  tariffs: [t],
};
const run = (medium = "Strom", tariffs = [t]) =>
  calculate({ ...db, tariffs }, { ...m, medium }, m.start, t.end);
test("Schaltmonat", () => expect(run().cost.toFixed(2)).toBe("37.70"));
test("Gas", () => expect(run("Gas").usage.toString()).toBe("275.5"));
test("Abwasser", () => expect(run("Wasser").variable.toString()).toBe("66.7"));
test("Wechsel", () =>
  expect(
    run("Strom", [
      { ...t, end: "2024-02-10" },
      { ...t, start: "2024-02-11", price: "1" },
    ]).variable.toString(),
  ).toBe("22"));
test("Steuer", () =>
  expect(run("Strom", [{ ...t, tax: "19" }]).cost.toFixed(2)).toBe("44.86"));
test("Überlauf", () =>
  expect(
    series(db, { ...m, initial: "999", limitValue: "1000" })[0].diff.toNumber(),
  ).toBe(130));
test("Lücke", () => expect(run("Gas", []).missing).toBe(true));
test("Abschläge und Erstattung", () => {
  const payments = ["Bezahlt", "Geplant", "Erstattung"].map((status, i) => ({
    contract: "1",
    status,
    date: t.start,
    amount: ["20", "30", "5"][i],
  }));
  const v = calculate({ ...db, payments }, m, t.start, t.end);
  expect(v.paid.add(v.planned).minus(v.cost).toFixed(2)).toBe("7.30");
});
test("Offener Tarif gilt höchstens bis zum Vertragsende", () => {
  const tariffs = [{ ...t, end: "" }];
  expect(run("Strom", tariffs).cost.toFixed(2)).toBe("37.70");
  const result = calculate(
    { ...db, tariffs, contracts: [{ ...db.contracts[0], end: "2024-02-10" }] },
    m,
    m.start,
    t.end,
  );
  expect(result.priced).toBe(10);
  expect(result.cost.toFixed(2)).toBe("13.00");
  expect(result.missing).toBe(true);
});
