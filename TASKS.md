# Stand 0.2.0-alpha · Zwischenversion, keine Produktionsfreigabe

## Bereits ausführbar
- Phase 1. Next App Router, Strict TypeScript, SQLite mit WAL, Passwort und Sitzung, Origin-Prüfung, deutsche Navigation und drei Darstellungsmodi.
- Phase 2. Zweistufige Einrichtung, Zähler und tägliche Einzelablesungen, Historie, Plausibilitäts- und Überlaufprüfung, Haupt- und Unterzähler, Einzelverträge, Tarifintervalle, Einzelzahlungen, Dashboard mit Datums- und Zählerfilter.
- Phase 3. Monatswerte, Pro-Kopf- und Flächenwerte, Jahresbudget, manueller Rechnungsabgleich und einfache lineare Szenarien bis Vertragsende.
- Phase 4. Fälligkeitshinweise, JSON-Import von Ablesungen, Export, lokale Dokumente mit Suche und Download.
- Phase 5. Manuelle CLI-Sicherung und Restore, GitHub-Abfrage auf Knopfdruck, Docker und CI-Prüfworkflow.
- Phase 6. 19 Vitest-Fälle, TypeScript, Produktionsbuild, Playwright-Smoke mit Neustart und Dokumentabruf, Sicherungsprüfung inklusive manipuliertem Backup. npm audit meldete bei der Prüfung keine bekannten Schwachstellen. Screenshots aus dem Testlauf.

## Nächster Durchlauf in dieser Reihenfolge
1. Fachliche Lücken zuerst in lib/calc.ts und Tests bearbeiten. Gas saisonal und anhand Vorjahr statt linear prognostizieren, Zukunftstarife und Einmaleffekte korrekt modellieren. Messlücken bei Rechnungen und Prognosen sperren. Tarifwechsel mit automatischem Abschluss des Vorgängers ohne Löschen, Mehrzählerverträge und fortlaufende Zahlungspläne ohne feste Anzahl ergänzen. Tests für Vertrags- und Zählerwechsel sowie Rückdatierung ausbauen.
2. Versionierte Folgemigrationen für Anbieter, Zeiträume, Zählerwechsel, Terminpläne, Budgets, Benachrichtigungen, Systemprotokolle und weitere Entitäten. Zugriffsschicht auf typisierte Antworten umstellen. Datums- und Mengenlimits härten, Schema für Import und verknüpfte Änderungen prüfen. Sitzungssperre, CSP ohne Inline-Skripte, Upload-Härtung und Proxy-Tests.
3. Assistent um optionale Zähler-, Tarif- und Sicherungsschritte erweitern. Mehrfacherfassung, Uhrzeiten, Zählertypen, Fotos, präzisere Einheiten, Archivierung, Warnschwellen, Ablesungsfilter, konfigurierbares Dashboard, Vergleiche, weitere Diagramme, Budgets je Medium und Verbrauchsziele. Aktuell ein Stand je Tag und nur EUR/Berlin.
4. Dokumentvorschau und Tags, CSV/XLSX und PDF-Berichtsexport, Spaltenzuordnung, Importvorschau und Fehlerbericht, optionale Integrationen, externe Benachrichtigungen und Diagnosebericht fehlen.
5. Backup-Planung, Aufbewahrung, Upload und Web-Restore, automatische Updateprüfung, unabhängige Signaturprüfung der Releases ergänzen. Live-Prüfung gegen veröffentlichtes Release steht aus. GHCR, ARM64, Release-Workflow, Lint, Issue- und PR-Vorlagen ergänzen.
6. Vollständige Browser-, API-, Sicherheits-, Last- und Barrierefreiheitstests, besonders Mobilnavigation, Zahlungen, Rechnungen, Prognosen und fehlerhafte Importe. CI auf GitHub, NAS, Raspberry Pi, Reverse-Proxy und echte Release-Updates noch nicht geprüft. Vor Freigabe alle Abnahmepunkte des Auftrags einzeln verifizieren.

Docker-Image lokal gebaut und mit Compose auf Port 3981 geprüft. Healthcheck erfolgreich, /api meldete den Einrichtungszustand. Beim Build in dieser Cloud musste das Proxy-Zertifikat als temporäres BuildKit-Secret ca übergeben werden.

Alpha-Kennzeichnung in README und App ergänzt. Keine Produktionsfreigabe.

## Installation und Aktualisierung
- scripts/install.sh kann ein Git-Projekt klonen, unter Debian oder Ubuntu Systempakete nachinstallieren und Compose starten. Test mit vorhandenem Docker und lokalem Testimage erfolgreich. Eine frische Paketinstallation und ARM64 noch prüfen.
- scripts/update.sh prüft stabile GitHub Releases. Der Live-Abruf ohne Release funktioniert. Versionsvergleich, Vorabversionen und Fehlerfälle sind durch Python-Tests abgedeckt.
- In einem separaten Compose-Projekt mit Testimages wurden Sicherung, fehlgeschlagener Healthcheck, Wiederherstellung und erfolgreicher Imagewechsel geprüft. Der SQLite-Test prüft auch Rollback von einem abweichenden Schema. Ein vollständiger Wechsel über ein veröffentlichtes Release steht aus.
Vorabversionen per CLI optional zugelassen. Kanalwahl, SemVer, Seitennavigation und enthaltene Commits getestet. Installation eines neuen echten Vorab-Releases noch offen.

Paketversion vereinheitlicht. Anzeige, Updatevergleich und Backup-Metadaten beziehen die Version aus package.json. Automatisierte Tests prüfen Versionsschema und Compose-Tag.

LAN-Zugriff über --bind für Neuinstallationen ergänzt. Private IPv4-Adresse, Compose-Konfiguration und Schutz vorhandener .env mit simuliertem Containerstart geprüft. Erreichbarkeit auf dem Zielserver ungeprüft.
Tarifkorrekturen im bestehenden Zeitraum mit Änderungsprotokoll umgesetzt. Preiswechsel mit automatischem Abschluss des Vorgängers weiterhin offen.
Browserprüfung bestanden. Korrektur des Grundpreises, ungültiges Enddatum, Änderungshistorie und Kosten nach Neustart geprüft.
Arbeitspreise für Strom und Gas in ct/kWh einschließlich Korrekturverlauf und Tagesanzahl in Übersichten umgesetzt. API und SQLite behalten EUR bei. Rechentests einschließlich Schaltjahr, Zeitumstellung und Einzeltag bestanden.
Produktionsbuild und Browserprüfung mit bestehendem Tarif, Preisänderung, Neustart sowie Zeiträumen von 383 Tagen und einem Tag bestanden.

Sammelabrechnung implementiert. Schema 2 ergänzt Zählwerksfaktor, Gasverteilung und Rechnungspositionen. Bestehende Zähler erhalten Faktor 1 und lineare Verteilung.
Geprüft mit 19 Vitest-Fällen, 7 Update-Tests, Sicherungs- und Migrationstest, TypeScript und Produktionsbuild. Im Browser wurden synthetische PDF, Korrektur, Monatsplan und die lokale Vorschau einer mehrseitigen Textrechnung mit manueller Freigabe und persistierten Positionen geprüft. Keine Echtdaten als Testdateien versioniert. Die PDF-Erkennung bleibt layoutabhängig. Keine OCR. Container-Neubau für diesen Stand noch offen.
Optionales Vertragsende, Überschneidungswarnung mit Vertragsdetails und Jahresprognose für offene Verträge ergänzt.
23 Tests, Migrationsprüfung, Produktionsbuild und Browserablauf mit Vertragswechsel, Konflikt und erneutem Laden bestanden.
Schema 3 ergänzt die optionale Kundennummer. Vertragsnummer ebenfalls optional. Datenübernahme bestehender Vertragsnummern, Sicherung und Wiederherstellung geprüft.
Produktionsbuild und Browserprüfung mit leeren Feldern und späterem Ergänzen beider Nummern bestanden.

Optionales Tarifende beim Anlegen und Korrigieren ergänzt. Berechnung und Anzeige berücksichtigen das Vertragsende. Formular und API prüfen Überschneidungen.
25 Unit-Tests, Typprüfung, Migration, Produktionsbuild und Browserablauf mit offenem Tarif, Vertragsende, Konflikt und nachträglicher Änderung bestanden.

Monatliche Abschlagsmaske mit Vertragsgrenzen, Vorschau, Terminprüfung und Bezahlt-Haken ergänzt. Individuelle Zahlungspläne bleiben verfügbar. 29 Unit-Tests und Typprüfung bestanden.
Migration, Sicherung, Produktionsbuild und Browser-Test bestanden. Drei Medien über drei Monate, 375 Pixel Dialogbreite, Statuswechsel nach Neuladen und Rücknahme geprüft.
Sammelhaken pro Fälligkeitsdatum mit Teilstatus, Prüfung auf zwischenzeitliche Statusänderungen und Ausschluss von Erstattungen. 29 Unit-Tests, Typprüfung, Produktionsbuild und Browser-Test mit mobiler Ansicht, Neuladen und Tastatur bestanden.
Ablesetabellen für Strom, Gas und Wasser mit Zeitraum- und Zählerfilter ergänzt. 29 Unit-Tests, Typprüfung, Produktionsbuild und Browser-Test für Grenztage, vorherigen Stand außerhalb des Filters, Schätzung, Unterzähler, leeren Zeitraum und Mobilansicht bestanden.

Passwortwechsel und lokaler Notfallreset mit Sitzungswiderruf umgesetzt. Typprüfung, 29 Unit-Tests, Produktionsbuild, Browser-Test mit zwei Sitzungen, interaktiver CLI-Test und Compose-Wrapper im isolierten Node-Container bestanden. Vollständigen Docker-Build in CI prüfen. Lokaler Docker-Speicher reichte nicht aus.
