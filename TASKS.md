# Stand 0.1.0 · Zwischenversion, keine Produktionsfreigabe

## Bereits ausführbar
- Phase 1. Next App Router, Strict TypeScript, SQLite mit WAL, Passwort und Sitzung, Origin-Prüfung, deutsche Navigation und drei Darstellungsmodi.
- Phase 2. Zweistufige Einrichtung, Zähler und tägliche Einzelablesungen, Historie, Plausibilitäts- und Überlaufprüfung, Haupt- und Unterzähler, Einzelverträge, Tarifintervalle, Einzelzahlungen, Dashboard mit Datums- und Zählerfilter.
- Phase 3. Monatswerte, Pro-Kopf- und Flächenwerte, Jahresbudget, manueller Rechnungsabgleich und einfache lineare Szenarien bis Vertragsende.
- Phase 4. Fälligkeitshinweise, JSON-Import von Ablesungen, Export, lokale Dokumente mit Suche und Download.
- Phase 5. Manuelle CLI-Sicherung und Restore, GitHub-Abfrage auf Knopfdruck, Docker und CI-Prüfworkflow.
- Phase 6. Acht Vitest-Fälle, TypeScript, Produktionsbuild, Playwright-Smoke mit Neustart und Dokumentabruf, Sicherungsprüfung inklusive manipuliertem Backup. npm audit meldete bei der Prüfung keine bekannten Schwachstellen. Screenshots aus dem Testlauf.

## Nächster Durchlauf in dieser Reihenfolge
1. Fachliche Lücken zuerst in lib/calc.ts und Tests bearbeiten. Gas saisonal und anhand Vorjahr statt linear prognostizieren, Zukunftstarife und Einmaleffekte korrekt modellieren. Messlücken bei Rechnungen und Prognosen sperren. Tarifwechsel mit automatischem Abschluss des Vorgängers ohne Löschen, Mehrzählerverträge und periodische Abschläge ergänzen. Tests für Vertrags- und Zählerwechsel sowie Rückdatierung ausbauen.
2. Versionierte Folgemigrationen für Anbieter, Zeiträume, Zählerwechsel, Terminpläne, Budgets, Benachrichtigungen, Systemprotokolle und weitere Entitäten. Zugriffsschicht auf typisierte Antworten umstellen. Datums- und Mengenlimits härten, Schema für Import und verknüpfte Änderungen prüfen. Passwortwechsel, Sitzungssperre, CSP ohne Inline-Skripte, Upload-Härtung und Proxy-Tests.
3. Assistent um optionale Zähler-, Tarif- und Sicherungsschritte erweitern. Mehrfacherfassung, Uhrzeiten, Zählertypen, Fotos, präzisere Einheiten, Archivierung, Warnschwellen, Ablesungsfilter, konfigurierbares Dashboard, Vergleiche, weitere Diagramme, CO₂, Budgets je Medium und Verbrauchsziele. Aktuell ein Stand je Tag und nur EUR/Berlin.
4. Dokumentvorschau und Tags, CSV/XLSX/PDF, Spaltenzuordnung, Importvorschau und Fehlerbericht, optionale Integrationen, externe Benachrichtigungen und Diagnosebericht fehlen.
5. Backup-Planung, Aufbewahrung, Upload und Web-Restore, automatische Updateprüfung, sichere Release-Verifikation, scripts/update.sh und Rollback mit Datenbankstand entwickeln. Keine Updateinstallation verfügbar. Live-Prüfung gegen veröffentlichtes Release steht aus. GHCR, ARM64, Release-Workflow, Lint, Issue- und PR-Vorlagen ergänzen.
6. Vollständige Browser-, API-, Sicherheits-, Last- und Barrierefreiheitstests, besonders Mobilnavigation, Zahlungen, Rechnungen, Prognosen und fehlerhafte Importe. CI auf GitHub, NAS, Raspberry Pi, Reverse-Proxy und Updates noch nicht geprüft. Vor Freigabe alle Abnahmepunkte des Auftrags einzeln verifizieren.

Docker-Image lokal gebaut und mit Compose auf Port 3981 geprüft. Healthcheck erfolgreich, /api meldete den Einrichtungszustand. Beim Build in dieser Cloud musste das Proxy-Zertifikat als temporäres BuildKit-Secret ca übergeben werden.

Alpha-Kennzeichnung in README und App ergänzt. Keine Produktionsfreigabe.
