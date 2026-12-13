import Decimal from "decimal.js";
import { day } from "./calc";

// API und Datenbank behalten EUR je Einheit, auch für bestehende Tarife.
export function priceUnit(medium: string) {
  return medium === "Wasser" ? "€/m³" : "ct/kWh";
}

export function displayPrice(euro: string, medium: string) {
  return new Decimal(euro).mul(medium === "Wasser" ? 1 : 100).toFixed();
}

export function centsToEuro(cents: string) {
  return new Decimal(cents).div(100).toFixed();
}

export function periodDays(start: string, end: string) {
  return day(end) - day(start) + 1;
}

export function duration(days: number) {
  return days === 1 ? "1 Tag" : days.toLocaleString("de-DE") + " Tage";
}
