Ein Haushalt mit Sitzungen. Zähler 1:n Ablesungen. Vertrag je Zähler mit Tarifversionen, Abschlägen und Rechnungen. Fremdschlüssel verhindern verwaiste Einträge. Keine Speicherung interpolierter Summen.

Schema 1 in migration.sql, Dokumenttabelle beim Öffnen in lib/db.ts. home ist auf ID 1 beschränkt. sessions speichert Token-Hashes und Ablaufzeiten. meters.number und readings(meter,date) sind eindeutig. contracts.meter sowie tariffs, payments und invoices über contract verwenden restriktive Fremdschlüssel. Die Route schreibt innerhalb BEGIN IMMEDIATE und validiert Nachbarn und Überschneidungen vor COMMIT. history protokolliert Änderungen an Ablesungen sowie Tarifkorrekturen mit ursprünglichen und neuen Werten. Korrekturen behalten die Tarif-ID und Vertragszuordnung. documents verweist optional auf Zähler, Vertrag und Rechnung und enthält die Originalbytes. Das vereinfacht konsistente Sicherungen, begrenzt aber derzeit die geeignete Datenmenge. Keine Migration von älteren Fremdschemata.

## Schema 2

Beim Öffnen führt lib/db.ts die Änderungen an Schema 1 in einer Transaktion aus. meters.multiplier ist der dezimale Zählwerksfaktor und meters.allocation bestimmt die Gasverteilung. positions gehört über invoice zu invoices und speichert je Beginn einen eindeutigen Abschnitt mit Ende, Verbrauch, Nettoarbeit, Nettogrundpreis, Steuer und Herkunft des Endstands. Das Löschen eines Rechnungsabschnitts entfernt dessen Positionen. Alte Rechnungen bleiben auch ohne Details lesbar.

Versorger aus dem Vertrag und Rechnungsnummer bilden den Gruppierungsschlüssel für die Ansicht. Eine Änderung des Versorgernamens ändert auch die Gruppierung. Der Zahlungsplan besteht aus einzelnen geplanten payments, die unabhängig von der Rechnung erhalten bleiben. Beim kombinierten Import gilt eine Transaktion für Rechnungen, Positionen und Zahlungen. Das Sicherungswerkzeug kann Schema 1 und 2 prüfen und wiederherstellen.
contracts.end ist bei einer unbefristeten Laufzeit NULL. Ein gesetztes Enddatum zählt zum Vertrag. Für denselben Zähler werden Überschneidungen innerhalb der Schreibtransaktion abgewiesen. Das bestehende Schema erlaubt NULL bereits.

## Schema 3

Die Spalte contracts.number bleibt die Vertragsnummer. contracts.customerNumber speichert die Kundennummer. Beide sind optionale Textfelder mit bis zu 150 Zeichen. Führende Nullen bleiben erhalten. Die internen Zuordnungen verwenden weiterhin die Vertrags-ID.

Das Feld `tariffs.end` erlaubt bereits NULL. Ohne eigenes Enddatum gilt das Vertragsende als letzter gültiger Tag. Sind beide Enddaten NULL, ist die Laufzeit offen. Tarifversionen desselben Vertrags dürfen sich auch an den Grenztagen nicht überschneiden.
