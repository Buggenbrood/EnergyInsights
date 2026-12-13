import "./style.css";
export const metadata = { title: "EnergyMonitor · Alpha" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <div className="alpha-warning" role="note">
          <b>ALPHA · Nur teilweise getestet</b> – Bitte nur Testdaten verwenden.
        </div>
        {children}
      </body>
    </html>
  );
}
