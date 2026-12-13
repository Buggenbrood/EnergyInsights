import { test, expect } from "vitest";
import { calculate, day, series } from "./calc";
import { share } from "./allocation";
import { groups, positionCheck } from "./billing";
import { parseBill } from "./invoice-pdf";
const start = "2024-01-01",
  end = "2024-12-31";
const m = {
  id: "1",
  initial: "0",
  start,
  medium: "Gas",
  allocation: "Saisonal",
  multiplier: "2.5",
};
const t = {
  contract: "1",
  start,
  end,
  base: "120",
  unit: "Jahr",
  heat: "10",
  factor: "1",
  price: "0.1",
  sewer: "0",
  fees: "0",
  tax: "10",
  bonus: "0",
};
const db = {
  meters: [m],
  readings: [
    {
      meter: "1",
      date: "2025-01-01",
      value: "40",
      kind: "Maschinell geschätzt",
    },
  ],
  contracts: [{ id: "1", provider: "Test", meter: "1", start, end }],
  tariffs: [t],
  payments: [],
  invoices: [],
};
test("Faktor und saisonale Abgrenzung erhalten die Jahresmenge", () => {
  const year = calculate(db, m, start, end),
    jan = calculate(db, m, start, "2024-01-31"),
    rest = calculate(db, m, "2024-02-01", end);
  expect(year.raw.toString()).toBe("100");
  expect(year.usage.toString()).toBe("1000");
  expect(jan.raw.toString()).toBe("17");
  expect(jan.usage.add(rest.usage).eq(year.usage)).toBe(true);
  expect(jan.estimated && jan.interpolated && jan.seasonal).toBe(true);
  expect(year.interpolated).toBe(false);
  expect(
    calculate(db, { ...m, medium: "Strom" }, start, "2024-01-31").raw.toFixed(
      2,
    ),
  ).toBe("8.47");
});
test("Teilintervalle am Jahreswechsel und Zählerüberlauf", () => {
  const [a, b, c] = ["2023-12-10", "2024-01-02", "2024-03-19"].map(day);
  expect(
    share(a, c, a, b, true)
      .add(share(a, c, b, c, true))
      .toFixed(9),
  ).toBe("1.000000000");
  expect(
    series(db, { ...m, initial: "90", limitValue: "100" })[0].diff.toNumber(),
  ).toBe(125);
});
test("Eigenkosten und Rechnungszeile getrennt, Datenlücken erkannt", () => {
  const row = { start, end, work: "100", base: "120", tax: "10" };
  const result = positionCheck(db, m, "1", row);
  expect(result.full).toBe(true);
  expect(result.gross.eq(242)).toBe(true);
  expect(result.v.cost.toFixed(2)).toBe("242.00");
  expect(positionCheck({ ...db, tariffs: [] }, m, "1", row).full).toBe(false);
});
test("Gleiche Nummer bei verschiedenen Anbietern bleibt getrennt", () => {
  const records = groups({
    ...db,
    contracts: [
      ...db.contracts,
      { id: "2", provider: "Test" },
      { id: "3", provider: "Separat" },
    ],
    invoices: ["1", "2", "3"].map((contract) => ({ contract, number: "A" })),
  });
  expect(records.map((r) => r.length)).toEqual([2, 1]);
});
test("PDF-Text mit zwei Medien, getrennten Zeiträumen und variablen Terminen", () => {
  const bill = parseBill(
    `Rechnungsnummer QA
Strom 01.01.24 - 31.01.24 31 200 kWh 55,00 €
Erdgas 01.01.24 - 29.02.24 60 1.234 kWh 150,00 €
Einzel-Bruttobeträge: Strom 20 € (inkl.), Erdgas 30 € (inkl.)
01.03.24 04.04.24 01.05.24
50 € 50 €
Berechnung Ihres Erdgasverbrauchs
01.01.24 - 29.02.24 60 14 03 10 100
Berechnung Ihres Arbeitspreises
Tarif 01.01.24 - 29.02.24 1.234 10,0 123,40
Berechnung Ihres Grundpreises
Tarif 01.01.24 - 29.02.24 60 1 36,5 6,00
Umsatzsteuer 19% 23,99
Erdgas 100,00 19% 19,00 119,00`,
    db,
  );
  expect(bill.items[1]).toMatchObject({
    contract: "1",
    usage: "1234",
    paid: "119.00",
    end: "2024-02-29",
  });
  expect(bill.items[1].positions[0]).toMatchObject({
    source: "Maschinell geschätzt",
    work: "123.40",
    base: "6.00",
    tax: "19",
  });
  expect(bill.plan).toHaveLength(4);
  expect(bill.plan[3].date).toBe("2024-04-04");
  expect(() => parseBill("no invoice", db)).toThrow();
});
