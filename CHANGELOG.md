# Entwicklungsstand 0.2.0-alpha

- Passwortwechsel unter Einstellungen und lokaler Notfallreset per CLI. Beide beenden alle Sitzungen.
- Die Übersichten für Strom, Gas und Wasser zeigen Ablesungen nach Zeitraum und Zähler mit Verbrauch und Tagesmittel.
- „Alle bezahlt“ markiert die Zahlungen eines Fälligkeitstags gemeinsam und zeigt teilweise bezahlte Termine an.
- Monatliche Abschläge gemeinsam nach Medium und Vertrag planen, Termine prüfen und Einzelzahlungen per Haken als bezahlt markieren.
- Tarifversionen können ohne Enddatum angelegt oder korrigiert werden. Sie enden dann mit dem Vertrag. Überschneidungen werden beim Ausfüllen angezeigt.
- Verträge haben getrennte optionale Felder für Kunden- und Vertragsnummer. Das bisherige Feld „Nummer“ bleibt als Vertragsnummer erhalten (Schema 3).
- Gemeinsame Rechnung über mehrere Verträge mit eigenen Zeiträumen, Positionsvergleich und Summen.
- Lokale PDF-Vorschau für unterstützte Textrechnungen. Optionaler Import einzelner Fälligkeiten als Zahlungsplan.
- Zählwerksfaktor, Kennzeichnung maschineller Schätzungen und optionale saisonale Gasverteilung.
- Automatische Migration auf Schema 2. Vor dem Wechsel sichern.

# Entwicklungsstand 0.1.0-alpha

Erste lokale Zwischenversion mit SQLite, Anmeldung, Zählern, Tarifen, Kostenanalyse, Dokumentablage und manueller Sicherung.

Automatisches Installationsskript für Debian und Ubuntu sowie hostseitiges Update aus stabilen GitHub Releases mit Backup und Rollback ergänzt.
Update-Skript um --prerelease und --alpha erweitert. Stabile Releases bleiben Standard. Vorhandene Commits werden übersprungen.
Tarifversionen lassen sich bei Eingabefehlern rückwirkend korrigieren. Die Tarifhistorie zeigt die geänderten Werte und den Zeitpunkt an.
Strom und Gas in ct/kWh erfassen und anzeigen. Wasser bleibt in €/m³. Die Übersichten zeigen die Anzahl der Kalendertage einschließlich beider Datumsgrenzen.
Verträge können unbefristet laufen. Warnungen bei überschneidenden Laufzeiten nennen den betroffenen Vertrag. Prognosen für offene Verträge beziehen sich auf das laufende Kalenderjahr.
