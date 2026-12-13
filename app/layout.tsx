import "./style.css";
import { appVersion, channel } from "../lib/version";
export const metadata = { title: `EnergyMonitor · ${appVersion}` };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        {channel && (
          <div className="alpha-warning" role="note">
            <b>{channel.toUpperCase()} · Nur teilweise getestet</b> – Bitte nur Testdaten verwenden.
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
