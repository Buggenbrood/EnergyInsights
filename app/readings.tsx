import { Data, Row, series, iso } from "../lib/calc";
import { duration } from "../lib/units";

const date = (s: string) => s.split("-").reverse().join(".");
function readingValue(value: string) {
  const [whole, fraction] = value.split(".");
  return (
    Number(whole).toLocaleString("de-DE") + (fraction ? "," + fraction : "")
  );
}
const quantity = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 });

export function ReadingTable({
  db,
  meters,
  start,
  end,
}: {
  db: Data;
  meters: Row[];
  start: string;
  end: string;
}) {
  // Compute intervals before filtering so the first visible reading keeps its predecessor.
  const rows = meters
    .flatMap((meter) =>
      series(db, meter)
        .filter(({ r }) => start <= r.date && r.date <= end)
        .map((entry) => ({ ...entry, meter })),
    )
    .sort(
      (a, b) =>
        b.r.date.localeCompare(a.r.date) ||
        a.meter.name.localeCompare(b.meter.name, "de"),
    );
  return (
    <article>
      <h3 id="reading-heading">Ablesungen im Zeitraum · {rows.length}</h3>
      {!rows.length ? (
        <p>Für diese Auswahl liegen keine Ablesungen vor.</p>
      ) : (
        <>
          <p>
            Der Verbrauch bezieht sich auf den vorherigen Stand desselben
            Zählers. Dieser kann vor dem gewählten Zeitraum liegen.
          </p>
          <table className="reading-table" aria-labelledby="reading-heading">
            <thead>
              <tr>
                {[
                  "Datum",
                  "Zähler",
                  "Zählerstand",
                  "Verbrauch",
                  "Ø pro Tag",
                  "Erfassung",
                ].map((title) => (
                  <th key={title} scope="col">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ r, meter, diff, rate, from, to, estimated }) => {
                const unit = meter.medium === "Strom" ? "kWh" : "m³";
                return (
                  <tr key={r.id}>
                    <td data-label="Datum">{date(r.date)}</td>
                    <td data-label="Zähler">
                      {meter.name}
                      <small>
                        Nr. {meter.number}
                        {meter.role === "Unterzähler" ? " · Unterzähler" : ""}
                      </small>
                    </td>
                    <td data-label="Zählerstand">
                      <b>
                        {readingValue(r.value)} {unit}
                      </b>
                    </td>
                    <td data-label="Verbrauch">
                      {quantity.format(diff.toNumber())} {unit}
                      <small>
                        seit {date(iso(from))} · {duration(to - from)}
                      </small>
                      {estimated && <small>Mit Schätzung</small>}
                    </td>
                    <td data-label="Ø pro Tag">
                      {quantity.format(rate.toNumber())} {unit}
                    </td>
                    <td data-label="Erfassung">
                      {r.kind}
                      {r.note && <small>{r.note}</small>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </article>
  );
}
