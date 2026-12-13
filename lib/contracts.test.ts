import { expect, test } from "vitest";
import {
  tariffWarning,
  contractWarning,
  forecastPeriod,
  overlaps,
} from "./contracts";

const current = {
  id: "1",
  meter: "2",
  name: "Basis",
  provider: "Test",
  start: "2025-01-01",
  end: "2025-06-30",
};
test("Endtag inklusive, Folgetag ohne Konflikt", () => {
  expect(
    contractWarning([current], { meter: 2, start: current.end }),
  ).toContain("Basis");
  expect(contractWarning([current], { meter: 2, start: "2025-07-01" })).toBe(
    "",
  );
});
test("Offener Vertrag erfasst auch zukünftige Laufzeiten", () => {
  expect(
    contractWarning([current], { meter: 2, start: "2024-01-01", end: "" }),
  ).toContain("30.06.2025");
  expect(
    contractWarning([{ ...current, end: null }], {
      meter: 2,
      start: "2030-01-01",
    }),
  ).toContain("unbefristet");
  expect(overlaps({ start: "2024-01-01", end: "2024-12-31" }, current)).toBe(
    false,
  );
});
test("Eigener Datensatz und andere Zähler lösen keine Warnung aus", () => {
  expect(contractWarning([current], { ...current, end: null })).toBe("");
  expect(contractWarning([current], { meter: 3, start: current.start })).toBe(
    "",
  );
});
test("Prognosegrenzen für unbefristete und befristete Verträge", () => {
  expect(forecastPeriod({ start: "2023-02-01" }, "2026-03-01")).toEqual({
    start: "2026-01-01",
    end: "2026-12-31",
  });
  expect(forecastPeriod({ ...current, end: "" }, "2025-02-01").end).toBe(
    "2025-12-31",
  );
  expect(forecastPeriod(current, "2025-02-01").end).toBe(current.end);
});
test("Offene Tarifversionen und inklusive Grenzen", () => {
  const open = { contract: 1, start: "2025-01-01", end: null };
  const prior = { contract: 1, start: "2024-01-01", end: "2024-12-31" };
  expect(tariffWarning([{ ...prior, id: 1 }], open)).toBe("");
  expect(
    tariffWarning([{ ...prior, id: 1 }], { ...open, start: prior.end }),
  ).toContain("Überschneidung");
  const saved = [{ ...open, id: 2 }];
  expect(tariffWarning(saved, { ...prior, end: "" })).toContain(
    "Überschneidung",
  );
  expect(tariffWarning(saved, { ...open, start: "2026-01-01" })).toContain(
    "Überschneidung",
  );
  expect(tariffWarning(saved, { ...open, id: "2" })).toBe("");
  expect(tariffWarning(saved, { ...open, contract: 2 })).toBe("");
});
