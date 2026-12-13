type Period = { start: string; end?: string | null };
type Contract = Period & {
  id?: string | number;
  meter: string | number;
  name?: string;
  provider?: string;
};

// Both boundary days belong to the contract. An empty end is unbounded.
export function overlaps(a: Period, b: Period) {
  return (!a.end || b.start <= a.end) && (!b.end || a.start <= b.end);
}

export function contractWarning(contracts: Contract[], candidate: Contract) {
  if (!candidate.start || !candidate.meter) return "";
  if (candidate.end && candidate.end < candidate.start)
    return "Das Vertragsende liegt vor dem Beginn.";
  const matches = contracts.filter(
    (c) =>
      String(c.id) !== String(candidate.id) &&
      String(c.meter) === String(candidate.meter) &&
      overlaps(c, candidate),
  );
  if (!matches.length) return "";
  const de = (date: string) => date.split("-").reverse().join(".");
  const conflicts = matches.map(
    (c) =>
      `„${c.name}“ (${c.provider}, ab ${de(c.start)}${c.end ? " bis einschließlich " + de(c.end) : ", unbefristet"})`,
  );
  return `Für diesen Zähler überschneidet sich die Laufzeit mit ${conflicts.join(" und ")}. Bitte die Laufzeiten anpassen. Bei einem reinen Tarifwechsel genügt eine neue Tarifversion im bestehenden Vertrag.`;
}

export function forecastPeriod(c: Period, now: string) {
  if (c.end) return { start: c.start, end: c.end };
  const year = now.slice(0, 4);
  return {
    start: c.start > year + "-01-01" ? c.start : year + "-01-01",
    end: year + "-12-31",
  };
}

type Tariff = Period & { id?: string | number; contract: string | number };
export function tariffWarning(tariffs: Tariff[], candidate: Tariff) {
  if (!candidate.contract || !candidate.start) return "";
  if (candidate.end && candidate.end < candidate.start)
    return "Das Tarifende liegt vor dem Beginn.";
  const match = tariffs.find(
    (t) =>
      String(t.contract) === String(candidate.contract) &&
      String(t.id) !== String(candidate.id) &&
      overlaps(t, candidate),
  );
  if (!match) return "";
  const de = (s: string) => s.split("-").reverse().join(".");
  return `Überschneidung mit dem Tarif ab ${de(match.start)}${match.end ? " bis einschließlich " + de(match.end) : " ohne eigenes Enddatum"}. Bitte die Laufzeiten anpassen. Bei einem Preiswechsel endet der bisherige Tarif am Vortag.`;
}
