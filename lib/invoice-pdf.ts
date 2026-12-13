import { overlaps } from "./contracts";
import { Bill, emptyItem, emptyPart, Item } from "./billing";
import type { Data } from "./calc";

const decimal = (v: string) => v.replaceAll(".", "").replace(",", ".");
function isoDate(raw: string) {
  const [day, month, year] = raw.split(".");
  return [year.length === 2 ? "20" + year : year, month, day].join("-");
}
const medium = (s: string) => (s === "Erdgas" ? "Gas" : s);

// Extraktion nur aus dem Textlayer. Keine ausführbaren PDF-Inhalte übernehmen.
export function parseBill(text: string, db: Data): Bill {
  const rows = text.split(/\r?\n/).map((x) => x.trim().replace(/\s+/g, " "));
  const bill: Bill = {
    number:
      text.match(/Rechnungs(?:nummer|-Nr\.?)\s*:?\s*([\w./-]+)/i)?.[1] || "",
    items: [],
    plan: [],
  };
  const monthly = new Map<string, string>();
  let item: Item | undefined;
  let section = "",
    dates: string[] = [];
  for (const row of rows) {
    const summary = row.match(
      /^(Strom|Erdgas|Gas|Wasser) (\d\d\.\d\d\.\d{2,4}) [-–] (\d\d\.\d\d\.\d{2,4}) \d+ ([\d.,]+) (?:kWh|m³|m3) ([\d.,]+) ?€$/,
    );
    if (summary) {
      const [, label, a, b, usage, total] = summary;
      const start = isoDate(a),
        end = isoDate(b);
      const candidates = db.contracts.filter(
        (c) =>
          overlaps({ start: c.start, end: c.end }, { start, end }) &&
          db.meters.some((m) => m.id === c.meter && m.medium === medium(label)),
      );
      bill.items.push({
        ...emptyItem(medium(label)),
        start,
        end,
        usage: decimal(usage),
        total: decimal(total),
        contract: candidates.length === 1 ? candidates[0].id : "",
      });
      continue;
    }
    const header = row.match(
      /Berechnung Ihres (Strom|Erdgas|Gas|Wasser)verbrauchs/i,
    );
    if (header) {
      item = bill.items.find((i) => i.medium === medium(header[1]));
      section = "meter";
    }
    if (/Berechnung Ihres (Arbeits|Mengen)preises/.test(row)) section = "work";
    if (row.includes("Berechnung Ihres Grundpreises")) section = "base";
    if (row.startsWith("Summe ") || row.startsWith("Nettobetrag "))
      section = "";
    const interval = row.match(
      /(\d\d\.\d\d\.\d{2,4}) [-–] (\d\d\.\d\d\.\d{2,4}) (.+)$/,
    );
    if (item && interval && section) {
      const start = isoDate(interval[1]),
        end = isoDate(interval[2]);
      let p = item.positions.find((p) => p.start === start && p.end === end);
      if (!p) {
        p = emptyPart(start, end);
        item.positions.push(p);
      }
      const tokens = interval[3].split(" ");
      if (section === "meter") {
        p.source =
          tokens[2] === "03"
            ? "Maschinell geschätzt"
            : tokens[2] === "06"
              ? "Gemessen"
              : tokens[2] === "50"
                ? "Versorger"
                : "Unbekannt";
      }
      if (section === "work") {
        p.usage = decimal(tokens[0]);
        p.work = decimal(tokens.at(-1)!);
      }
      if (section === "base") p.base = decimal(tokens.at(-1)!);
    }
    const tax = row.match(/^Umsatzsteuer ([\d.,]+)\s*%/);
    if (tax && item) for (const p of item.positions) p.tax = decimal(tax[1]);
    const paid = row.match(
      /^(Strom|Erdgas|Gas|Wasser) [\d.,]+ [\d.,]+\s*% [\d.,]+ ([\d.,]+)$/,
    );
    if (paid && item && item.medium === medium(paid[1]))
      item.paid = decimal(paid[2]);
    if (row.includes("Einzel-Bruttobeträge"))
      for (const match of row.matchAll(
        /(Strom|Erdgas|Gas|Wasser) ([\d.,]+)\s*€/g,
      ))
        monthly.set(medium(match[1]), decimal(match[2]));
    if (/^\d\d\.\d\d\.\d{2,4} \d\d\.\d\d\./.test(row))
      dates = row.match(/\d\d\.\d\d\.\d{2,4}/g) || [];
    if (dates.length && /^([\d.,]+\s*€\s*){2,}$/.test(row)) {
      const count = [...row.matchAll(/€/g)].length;
      for (const date of dates.slice(0, count))
        for (const [key, amount] of monthly) {
          const index = bill.items.findIndex((i) => i.medium === key);
          if (index >= 0)
            bill.plan.push({
              contract: String(index),
              date: isoDate(date),
              amount,
            });
        }
      dates = [];
    }
  }
  if (!bill.items.length)
    throw Error(
      "Keine passenden Abrechnungszeilen erkannt. Bitte manuell erfassen.",
    );
  return bill;
}

export async function readBill(file: File, db: Data) {
  if (file.size > 5 * 1024 * 1024) throw Error("PDF zu groß (maximal 5 MiB).");
  const data = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...data.slice(0, 5)) !== "%PDF-")
    throw Error("Bitte eine PDF auswählen.");
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdf.getDocument({
    data,
    disableFontFace: true,
    useWasm: false,
    stopAtErrors: true,
  });
  task.onPassword = () => {
    void task.destroy();
  };
  const lines: string[] = [];
  try {
    const doc = await task.promise;
    if (doc.numPages > 40) throw Error("Maximal 40 PDF-Seiten.");
    let count = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      count += items.length;
      if (count > 75000) throw Error("Zu viele PDF-Textelemente.");
      const words = items
        .flatMap((i) =>
          "str" in i && i.str.trim()
            ? [{ x: i.transform[4], y: i.transform[5], s: i.str.trim() }]
            : [],
        )
        .sort((a, b) => b.y - a.y);
      let y = Infinity;
      let line: typeof words = [];
      const flush = () => {
        if (line.length)
          lines.push(
            line
              .sort((a, b) => a.x - b.x)
              .map((i) => i.s)
              .join(" "),
          );
        line = [];
      };
      for (const word of words) {
        if (y - word.y > 3) {
          flush();
          y = word.y;
        }
        line.push(word);
      }
      flush();
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
  return parseBill(lines.join("\n"), db);
}
