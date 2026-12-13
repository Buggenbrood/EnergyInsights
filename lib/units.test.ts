import { expect, test } from "vitest";
import {
  centsToEuro,
  displayPrice,
  duration,
  periodDays,
  priceUnit,
} from "./units";

test.each(["Strom", "Gas"])("%s zeigt Cent und speichert Euro", (medium) => {
  expect(priceUnit(medium)).toBe("ct/kWh");
  expect(displayPrice("0.325", medium)).toBe("32.5");
  expect(centsToEuro(displayPrice("0.09765432", medium))).toBe("0.09765432");
  expect(centsToEuro("0")).toBe("0");
});
test("Wasser bleibt in Euro", () => {
  expect(priceUnit("Wasser")).toBe("€/m³");
  expect(displayPrice("2.54", "Wasser")).toBe("2.54");
});
test("Kalendertage inklusive beider Grenzen", () => {
  expect(duration(periodDays("2025-09-26", "2026-10-13"))).toBe("383 Tage");
  expect(duration(periodDays("2024-02-29", "2024-02-29"))).toBe("1 Tag");
  expect(periodDays("2024-02-01", "2024-02-29")).toBe(29);
  expect(periodDays("2026-03-28", "2026-03-30")).toBe(3);
});
