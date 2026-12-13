import { expect, test } from "vitest";
import { dueDate, previewPlan } from "./installments";
const db = {
  contracts: [
    { id: "1", name: "Basis", start: "2023-01-01", end: "2024-02-29" },
    { id: "2", name: "Flex", start: "2024-03-01", end: "" },
    { id: "3", name: "Wasser", start: "2023-01-01", end: "" },
  ],
  payments: [],
};
test("Fälligkeit bleibt nach kurzen Monaten erhalten", () => {
  expect([0, 1, 2].map((n) => dueDate("2024-01", 31, n))).toEqual([
    "2024-01-31",
    "2024-02-29",
    "2024-03-31",
  ]);
  expect(dueDate("2024-12", 30, 2)).toBe("2025-02-28");
});
test("Monatssumme bei Vertragswechsel und Centbeträgen", () => {
  const r = previewPlan(db, "2024-02", "2024-03", 31, {
    1: "20,10",
    2: "19.99",
    3: "0,20",
  });
  expect(r.error).toBe("");
  expect(r.months.map((m) => m.total.toFixed(2))).toEqual(["20.30", "20.19"]);
  expect(r.plan.map((p) => p.contract)).toEqual(["1", "3", "2", "3"]);
});
test("Ungültige Zeiträume und Beträge", () => {
  for (const amount of ["-1", "0", "0,001", "1e2"])
    expect(
      previewPlan(db, "2024-01", "2024-01", 1, { 1: amount }).error,
    ).toBeTruthy();
  expect(previewPlan(db, "2024-01", "2023-01", 1, {}).error).toBeTruthy();
  expect(previewPlan(db, "2024-01", "2029-01", 1, {}).error).toContain("60");
  expect(previewPlan(db, "2024-03", "2024-03", 1, { 1: "1" }).error).toContain(
    "Vertragslaufzeit",
  );
});
test("Belegte Termine und Erstattungen", () => {
  const run = (status: string) =>
    previewPlan(
      { ...db, payments: [{ date: "2024-01-01", contract: "1", status }] },
      "2024-01",
      "2024-01",
      1,
      { 1: "2", 3: "" },
    );
  expect(run("Bezahlt").error).toContain("bereits");
  expect(run("Erstattung").plan).toHaveLength(1);
});
