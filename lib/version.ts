import manifest from "../package.json";

export const appVersion = manifest.version;
export const channel = appVersion.split("-")[1];

// Die Web-Abfrage liefert ausschließlich stabile GitHub Releases.
export function newerStable(candidate: string, installed = appVersion) {
  const [base, suffix] = installed.split("-");
  const order = candidate.localeCompare(base, "en", { numeric: true });
  return order > 0 || (order === 0 && Boolean(suffix));
}
