import D from "decimal.js";
import { calculate, Data, Row } from "./calc";
import { periodDays } from "./units";

export type Part = {
  start: string;
  end: string;
  usage: string;
  work: string;
  base: string;
  tax: string;
  source: string;
};
export type Item = {
  id?: string;
  medium: string;
  contract: string;
  start: string;
  end: string;
  total: string;
  paid: string;
  usage: string;
  positions: Part[];
};
export type Due = { date: string; amount: string; contract: string };
export type Bill = { number: string; items: Item[]; plan: Due[] };
export const emptyItem = (medium = "Strom"): Item => ({
  medium,
  contract: "",
  start: "",
  end: "",
  total: "",
  paid: "",
  usage: "",
  positions: [],
});
export function emptyPart(start = "", end = ""): Part {
  return {
    start,
    end,
    usage: "",
    work: "",
    base: "",
    tax: "",
    source: "Unbekannt",
  };
}

export function positionCheck(db: Data, m: Row, contract: string, p: Row) {
  const v = calculate(db, m, p.start, p.end, contract);
  const full = !v.missing && v.priced === periodDays(p.start, p.end);
  const net = new D(p.work).plus(p.base);
  const gross = net.mul(new D(p.tax).div(100).add(1));
  const ownNet = v.netWork.add(v.netBase).add(v.netOther);
  const contractEnd = db.contracts.find((c) => c.id === contract)?.end;
  const comparableNet = !db.tariffs.some(
    (t) =>
      t.contract === contract &&
      t.start <= p.end &&
      (!t.end || t.end >= p.start) &&
      (!contractEnd || contractEnd >= p.start) &&
      +t.tax === 0 &&
      +p.tax > 0,
  );
  return { v, full, net, gross, ownNet, comparableNet };
}
export function groups(db: Data) {
  const map = new Map<string, Row[]>();
  for (const item of db.invoices) {
    const c = db.contracts.find((c) => c.id === item.contract)!;
    const key = JSON.stringify([c.provider, item.number]);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(item);
  }
  return [...map.values()];
}
export function existing(db: Data, records: Row[]): Bill {
  return {
    number: records[0].number,
    plan: [],
    items: records.map((r) => {
      const c = db.contracts.find((c) => c.id === r.contract)!;
      const m = db.meters.find((m) => m.id === c.meter)!;
      return {
        ...emptyItem(m.medium),
        ...r,
        positions: db.positions
          .filter((p) => p.invoice === r.id)
          .map((p) => ({ ...emptyPart(), ...p })),
      };
    }),
  };
}
