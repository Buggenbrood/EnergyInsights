import { displayPrice, priceUnit } from "../lib/units";
import { Data, Row } from "../lib/calc";
export function contractLabel(c: Row) {
  return [
    c.provider,
    c.name,
    c.customerNumber && "Kundennr. " + c.customerNumber,
    c.number && "Vertragsnr. " + c.number,
  ]
    .filter(Boolean)
    .join(" · ");
}
export const media = ["Strom", "Gas", "Wasser"];
export const labels: Row = {
  meters: "Zähler",
  readings: "Ablesung",
  contracts: "Vertrag",
  tariffs: "Tarifversion",
  payments: "Zahlung",
  invoices: "Abrechnung",
  home: "Haushalt",
};
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
type Field = [string, string, (string | string[])?, string?];
const name: Field = ["name", "Bezeichnung"],
  number: Field = ["number", "Nummer"],
  meter: Field = ["meter", "Zähler", "meters"],
  contract: Field = ["contract", "Vertrag", "contracts"],
  optionalEnd: Field = ["end", "Ende (optional, einschließlich)", "date", ""],
  start: Field = ["start", "Beginn", "date"],
  end: Field = ["end", "Ende (einschließlich)", "date"],
  date: Field = ["date", "Datum", "date"],
  note: Field = ["note", "Notiz (optional)"],
  zero = "0";
export const fields: Record<string, Field[]> = {
  home: [
    ["name", "Haushaltsname"],
    ["people", "Personen", "number", "1"],
    ["area", "Wohnfläche (m²)", "number"],
    ["budget", "Jahresbudget (€ · 0 deaktiviert)", "number", zero],
  ],
  meters: [
    name,
    number,
    ["medium", "Medium", media],
    start,
    ["initial", "Anfangsstand", "number"],
    ["multiplier", "Zählwerksfaktor", "number", "1"],
    ["allocation", "Gasverteilung", ["Linear", "Saisonal"]],
    ["interval", "Ableseintervall (Tage)", "number", "30"],
    ["role", "Einordnung", ["Hauptzähler", "Unterzähler"]],
    ["status", "Status", ["Aktiv", "Archiv"]],
    ["limitValue", "Überlauf bei (0 deaktiviert)", "number", zero],
    note,
  ],
  readings: [
    meter,
    date,
    ["value", "Zählerstand", "number"],
    [
      "kind",
      "Erfassungsart",
      [
        "Abgelesen",
        "Geschätzt",
        "Maschinell geschätzt",
        "Versorger",
        "Importiert",
        "Automatisch",
        "Korrigiert",
      ],
    ],
    note,
  ],
  contracts: [
    meter,
    name,
    ["provider", "Versorger"],
    ["customerNumber", "Kundennummer (optional)"],
    ["number", "Vertragsnummer (optional)"],
    start,
    optionalEnd,
  ],
  tariffs: [
    contract,
    start,
    optionalEnd,
    ["price", "Arbeitspreis", "number"],
    ["base", "Grundpreis €", "number", zero],
    ["unit", "Grundpreis je", ["Monat", "Tag", "Jahr"]],
    ["heat", "Brennwert Gas (kWh/m³)", "number"],
    ["factor", "Zustandszahl Gas", "number"],
    ["sewer", "Abwasser €/m³", "number", zero],
    ["tax", "USt. zusätzlich % (0 bei brutto)", "number", zero],
    ["fees", "Einmalgebühr €", "number", zero],
    ["bonus", "Einmalbonus €", "number", zero],
  ],
  payments: [
    contract,
    date,
    ["amount", "Betrag €", "number"],
    ["status", "Status", ["Bezahlt", "Geplant", "Erstattung", "Offen"]],
    note,
  ],
  invoices: [
    contract,
    number,
    start,
    end,
    ["usage", "Verbrauch (kWh oder m³ Wasser)", "number"],
    ["total", "Kosten €", "number"],
    ["paid", "Abschläge €", "number"],
  ],
};
export function Fields({
  db,
  k,
  initial,
  selected,
  select,
}: {
  db: Data;
  k: string;
  initial: Row;
  selected: string;
  select: (v: string) => void;
}) {
  const medium =
    k === "meters"
      ? selected || initial.medium || "Strom"
      : db.meters?.find(
          (m) => m.id === db.contracts.find((c) => c.id === selected)?.meter,
        )?.medium;
  return (
    <div className="fields">
      {fields[k].map(([key, title, type = "text", fallback]) => {
        const value =
          initial[key] ?? fallback ?? (type === "date" ? today() : "");
        if (key === "allocation" && medium !== "Gas")
          return (
            <input key={key} type="hidden" name="allocation" value="Linear" />
          );
        if (key === "price") {
          if (!medium) return null;
          const unit = priceUnit(medium);
          return (
            <label key={unit}>
              {title} ({unit})
              <input
                required
                type="number"
                name={medium === "Wasser" ? "price" : "priceCents"}
                min="0"
                step={medium === "Wasser" ? "0.00000001" : "0.000001"}
                defaultValue={value ? displayPrice(value, medium) : ""}
              />
            </label>
          );
        }
        if (k === "tariffs" && initial.id && key === "contract") {
          const linked = db.contracts.find((c) => c.id === initial.contract);
          return (
            <div key={key}>
              <input type="hidden" name={key} value={initial.contract} />
              <small>Vertrag</small>
              <div>{linked && contractLabel(linked)}</div>
            </div>
          );
        }
        if (
          (["heat", "factor"].includes(key) && medium !== "Gas") ||
          (key === "sewer" && medium !== "Wasser")
        )
          return (
            <input
              type="hidden"
              name={key}
              key={key}
              value={key === "sewer" ? 0 : 1}
            />
          );
        return (
          <label key={key}>
            {title}
            {Array.isArray(type) ? (
              <select
                name={key}
                defaultValue={value}
                onChange={
                  key === "medium" ? (e) => select(e.target.value) : undefined
                }
              >
                {type.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            ) : ["meters", "contracts"].includes(type) ? (
              <select
                required
                name={key}
                defaultValue={value}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">Bitte auswählen</option>
                {db[type].map((r) => (
                  <option key={r.id} value={r.id}>
                    {type === "contracts"
                      ? contractLabel(r)
                      : r.name + " · " + r.number}
                  </option>
                ))}
              </select>
            ) : (
              <input
                required={
                  key !== "note" &&
                  !(k === "tariffs" && key === "end") &&
                  !(
                    k === "contracts" &&
                    ["end", "number", "customerNumber"].includes(key)
                  )
                }
                type={type}
                name={key}
                defaultValue={value}
                min={type === "number" ? 0 : undefined}
                step="any"
              />
            )}
          </label>
        );
      })}
    </div>
  );
}
