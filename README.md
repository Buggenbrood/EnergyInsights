# EnergyInsights · EnergyMonitor 0.2.0-alpha · ALPHA

> [!WARNING]
> **ALPHAVERSION – NUR TEILWEISE GETESTET**
>
> Diese Version ist für Tests mit Beispieldaten gedacht. Funktionen fehlen oder sind noch ungetestet. Berechnungen können fehlerhaft sein und Daten können verloren gehen. Bitte verwende die Ergebnisse nicht für verbindliche Abrechnungen.
>
> [Teststand und bekannte Einschränkungen](TASKS.md)

EnergyMonitor erfasst Strom-, Gas- und Wasserverbrauch für einen Haushalt und speichert die Daten lokal in SQLite.

## Automatische Installation

Unter Debian oder Ubuntu auf AMD64 oder ARM64 das [Installationsskript](https://raw.githubusercontent.com/Buggenbrood/EnergyInsights/main/scripts/install.sh) herunterladen und im gewünschten übergeordneten Verzeichnis ausführen. Für die Systempakete und ggf. Docker wird sudo oder root benötigt. Das Skript als normaler Benutzer aus einem vertrauenswürdigen Verzeichnis starten.

```sh
curl -fsSL https://raw.githubusercontent.com/Buggenbrood/EnergyInsights/main/scripts/install.sh -o install.sh
# Vor der Ausführung die heruntergeladene Datei prüfen.
bash install.sh
```

Ohne curl die verlinkte Datei im Browser speichern und mit Bash ausführen. Im bereits geklonten Projekt genügt `./scripts/install.sh`. Das Skript installiert bei Bedarf Git, Python 3, Docker Engine, Buildx und Compose aus den Systemquellen und dem signierten Docker-Paketarchiv. Es entfernt keine konkurrierenden Docker-Pakete. Konflikte müssen vorab aufgelöst werden. Ein funktionierendes Docker mit Compose und Buildx wird weiterverwendet.

Das Skript klont den aktuellen Alpha-Stand nach ./EnergyInsights (optional INSTALL_DIR setzen), baut die Anwendung mit npm ci im Container und wartet auf den Healthcheck. Node.js und SQLite werden auf dem Host nicht benötigt. Im Browser http://127.0.0.1:3000 öffnen. Beim ersten Start ist Internetzugriff erforderlich.

## Zugriff von einem anderen Gerät im LAN

Bei `127.0.0.1:3000->3000/tcp` ist die App nur direkt am Server erreichbar. Der Container kann dabei als gesund angezeigt werden. Die private IPv4-Adresse des Servers zum Beispiel mit `hostname -I` ermitteln. Die Adresse der LAN-Schnittstelle wählen. Im folgenden Beispiel lautet sie `192.168.1.50`.

**Bereits installiert** — Im Projektverzeichnis die Datei `.env` anlegen oder bearbeiten. Genau eine Zeile `BIND=192.168.1.50` setzen, andere Einstellungen erhalten. Danach ausführen:

```sh
docker compose up -d --wait
docker compose port app 3000
```

Der zweite Befehl sollte die Server-IP mit dem konfigurierten Port ausgeben. Die Adresse im Browser ist in diesem Beispiel `http://192.168.1.50:3000`. Bei einem Wechsel der Server-IP die Einstellung anpassen. Eine Änderung der IP erfordert das Neuerstellen des Containers, ein einfacher Neustart reicht nicht. Das Volume bleibt erhalten. Mit `BIND=127.0.0.1` und demselben Compose-Befehl wird der Zugriff wieder lokal begrenzt.

**Neuinstallation** — Das heruntergeladene Skript mit `bash install.sh --bind 192.168.1.50` starten. Das Skript speichert die Adresse dauerhaft und überschreibt keine vorhandene .env.

Nur im vertrauenswürdigen LAN nutzen. Wer zuerst auf die Einrichtung zugreift, kann das Passwort festlegen. Am sichersten zuerst lokal einrichten. HTTP überträgt das Passwort unverschlüsselt. Für HTTPS siehe Reverse-Proxy-Hinweise. Keine Portweiterleitung ins Internet einrichten.

## Updates aus GitHub Releases

Im installierten Git-Klon auf dem Host ausführen. Die App muss mit demselben Compose-Projekt und derselben .env laufen.

```sh
cd EnergyInsights
./scripts/update.sh --check
./scripts/update.sh
```

Der erste Befehl für das Skript prüft nur. Der zweite installiert bei Bedarf das neueste stabile GitHub Release. Ohne ein neueres Release ändert sich nichts. Standardmäßig bleiben Vorabversionen ausgeschlossen. Reine Commits auf main und Entwürfe werden immer ignoriert. Frühere Klone ohne Skript bei sauberem Arbeitsverzeichnis einmal mit `git pull --ff-only` ergänzen. Ein ZIP ohne Git-Historie unterstützt keine Updates. Lokale Änderungen vorab sichern. Für einen eigenen Fork REPOSITORY als Umgebungsvariable im Terminal exportieren.

### Versionsschema

Die Projektversion steht in `package.json`. Alpha-Versionen tragen den Zusatz `-alpha`, Beta-Versionen `-beta`. Stabile Versionen haben keinen Zusatz. Für jede Veröffentlichung müssen Paketversion und Git-Tag zusammenpassen. Alpha und Beta werden auf GitHub als Vorabversion markiert.

### Alpha und Beta

```sh
./scripts/update.sh --prerelease --check  # nur prüfen
./scripts/update.sh --prerelease          # bei neuerer Version installieren
```

`--alpha` ist ein Alias für `--prerelease`. Beide Optionen gelten nur für diesen Aufruf und berücksichtigen auch stabile Releases. Das Skript wählt die höchste passende SemVer-Version, unabhängig vom Veröffentlichungsdatum. Die Reihenfolge lautet `0.5.0-alpha`, `0.5.0-beta`, `0.5.0`. Ohne Option werden wieder nur neuere stabile Releases angeboten. Es erfolgt kein Downgrade.

Vorabversionen können Datenverlust verursachen. Vor dem Test extern sichern. Ein Tag auf einem bereits enthaltenen Commit wird übersprungen. Für neue Releases muss die Version in package.json dem Tag ohne führendes v entsprechen. Das Git-Repository darf keine lokalen Änderungen enthalten.

Das Skript prüft Tag, GitHub-Commit, Abstammung und Paketversion vor dem Wechsel. Es vertraut dem konfigurierten GitHub-Repository. Eine unabhängige Signaturprüfung des Release-Autors erfolgt nicht. Das Image wird lokal gebaut. Danach stoppt das Skript die App kurz, sichert SQLite einschließlich Dokumenten und startet die neue Version mit dem bisherigen Volume. Erst nach erfolgreichem Healthcheck wird der Git-Stand aktualisiert.

Während des Updates keine Änderungen vornehmen. Bei fehlgeschlagenem Start versucht das Skript den alten Datenbankstand und das bisherige Image wiederherzustellen. Änderungen seit der Sicherung können dabei verloren gehen. Eine zusätzliche Wiederherstellungskopie kann Sitzungsdaten enthalten und muss vertraulich bleiben. Bei unterbrochenem Rollback die ausgegebene Sicherungskennung aufbewahren und vor einem Neustart Image und Volume prüfen. Vor größeren Updates zusätzlich extern sichern.

## Manuelle Installation

Aus dem entpackten Projektverzeichnis mit Docker Engine und Compose v2 starten. Alternativ das Repository mit `git clone https://github.com/Buggenbrood/EnergyInsights.git` klonen und mit `cd EnergyInsights` ins Projekt wechseln. Für den ersten Build sind Internetzugang und mehrere GB freier Speicher erforderlich.

```sh
docker compose up -d
docker compose ps
```

http://127.0.0.1:3000 öffnen. Die erste Person mit Zugriff legt das Passwort fest. Bis dahin ausschließlich lokal erreichbar halten. Die Daten liegen im Docker-Volume localdata unter /app/data. Den Compose-Projektnamen beibehalten, auch wenn sich der Verzeichnisname ändert. Kein down -v verwenden. Bei belegtem Port .env.example als .env kopieren und PORT ändern. Für Logs docker compose logs --tail 100 app verwenden. Bei fehlender Schreibberechtigung prüfen, ob der Volume-Eigentümer UID 1000 ist.

Auf Raspberry Pi mit 64-Bit-Linux oder einem NAS mit Compose das gleiche Verfahren nutzen. Für die Ersteinrichtung ggf. SSH-Tunnel zum lokalen Port verwenden. ARM64 und NAS sind noch nicht getestet. Kein Docker-Socket im Container erforderlich.

Alternativ Node 24.22.3 mit npm verwenden. Im Projektordner npm ci, npm run build und npm start -- -H 127.0.0.1 ausführen. Daten liegen dann direkt in ./data. Für Entwicklung npm run dev -- -H 127.0.0.1 verwenden. Nie mehrere Instanzen auf derselben Datenbank betreiben.

## Bedienung

1. Haushalt und Passwort einrichten. Passwort sicher verwahren. Bei Verlust ist ein lokaler Reset möglich.
2. Unter Zähler einen Anfangsstand am Anfangstag eintragen. Strom wird in kWh, Gas und Wasser in m³ erfasst. Unterzähler zählen nur in der Einzelansicht. Bei einem Wechsel den Endstand erfassen, alten Zähler archivieren und neuen mit eigenem Anfangswert anlegen. Archivierte Messwerte bleiben in den Summen. Überlaufgrenze nur für echte Rollenzähler setzen, etwa 100000 bei fünf Stellen.
3. Über Ablesung einen späteren Stand erfassen. Ein Stand pro Zähler und Kalendertag. Die App interpretiert Stände als Tagesbeginn. Vom 1. Januar bis zum 1. Februar wird die Differenz gleichmäßig auf die 31 Januartage verteilt. Geschätzte und interpolierte Werte fließen ein. Keine Extrapolation fehlender Messungen in der Kostenansicht.
4. Der Versorger ist erforderlich. Kundennummer und Vertragsnummer sind unabhängig voneinander optional und können später ergänzt werden. Für einen unbefristeten Vertrag das Enddatum leer lassen. Auch bei bestehenden Verträgen lässt sich das Ende entfernen oder später ergänzen. Überschneiden sich zwei Verträge am selben Zähler, nennt die Warnung den betroffenen Vertrag. Zum Wechsel den bisherigen Vertrag spätestens am Vortag beenden. Tarifversionen ohne eigenes Enddatum gelten bis zum Vertragsende oder bei unbefristeten Verträgen auf unbestimmte Zeit. Ein ausdrücklich gesetztes Tarifende darf nicht nach dem Vertragsende liegen. Bei einem reinen Tarifwechsel den Vertrag behalten. Überschneidungen innerhalb eines Vertrags verhindern das Speichern. Bestehende Laufzeiten werden nicht automatisch gekürzt. Bei Eingabefehlern unter **Verträge und Tarife → Tarifhistorie → Tarif korrigieren** den gespeicherten Wert ändern und speichern. Die Kosten werden für den gesamten betroffenen Zeitraum neu berechnet. Unter **Korrekturen** bleiben Zeitpunkt und geänderte Werte nachvollziehbar. Der Vertrag bleibt zugeordnet. Bei einer tatsächlichen Preisänderung nur das Enddatum des bisherigen Tarifs auf den Vortag setzen und eine neue Tarifversion ab dem Stichtag anlegen.
5. Für Strom und Gas den Arbeitspreis in ct/kWh eingeben, beispielsweise 32,5 für 32,5 Cent pro kWh. Wasser bleibt in €/m³. Datenbank, API und JSON-Export verwenden weiterhin Euro je Einheit. Bestehende Tarife werden beim Anzeigen automatisch umgerechnet. Gas wird pro Tarif mit Brennwert und Zustandszahl multipliziert. Wasser enthält zusätzlich Abwasser. Grundpreis wird je Tag anteilig nach realer Monats- oder Jahreslänge berechnet. Gebühren und Bonus fallen am ersten Tarifdatum an. Bei Bruttopreisen die zusätzliche Steuer bei null belassen. Rundung auf Cent erst für die Anzeige. Bei Messlücken fallen bekannte Fixkosten weiter an. Tariflücken ergeben Teilsummen.
6. Zahlungen einzeln oder als Plan eintragen. Erstattungen werden abgezogen. Für Prognosen geplante und offene Zahlungen bis Vertragsende eintragen. Unbefristete Verträge werden vom Jahresanfang oder späteren Vertragsbeginn bis zum 31. Dezember des laufenden Jahres hochgerechnet. Die einfache Hochrechnung verwendet die bisherigen variablen und fixen Tageskosten einschließlich Einmaleffekten. Nur variable Restkosten variieren um ±15 %. Positiver Saldo aus Zahlungssumme minus Kosten bedeutet Guthaben. Keine verlässliche Gasprognose. Rechnungswerte im gleichen Zeitraum vergleichen. Abweichungen können durch Rundung und Schätzung entstehen.
7. Einstellungen enthalten die letzten 100 Ablesungsänderungen, Haushaltsdaten, Darstellung und die manuelle GitHub-Abfrage. Nur diese Abfrage braucht im Betrieb Internet. REPOSITORY setzt den Pfad Inhaber/Projekt. Keine automatische Installation.
8. Dokumente als PDF, JPEG oder PNG bis 5 MiB zuordnen. Dateien werden als SQLite-BLOB gespeichert und nur als Download ausgeliefert. Die Signaturprüfung ersetzt keinen Virenscanner.

Die Übersichten zählen alle Kalendertage von Anfang bis Ende einschließlich beider Datumsgrenzen. Die Angaben pro Zähler zeigen separat, für wie viele Tage Ablesungen und Tarife vorliegen.

In **Strom**, **Gas** und **Wasser** zeigt die Tabelle „Ablesungen im Zeitraum“ die gespeicherten Ablesungen einschließlich beider Grenztage, neueste zuerst. „Alle Zähler“ enthält auch gekennzeichnete Unterzähler. Diese fließen weiterhin nicht in die Gesamtsummen ein. Die Tabelle enthält keine interpolierten Tageswerte. Verbrauch und Tagesmittel beziehen sich jeweils auf das vollständige Intervall seit dem vorherigen Stand desselben Zählers oder seinem Anfangsstand. Liegt der vorherige Stand außerhalb des Filters, kann die Summe der Zeilen vom anteiligen Verbrauch in der Übersicht abweichen.

## Passwort ändern oder zurücksetzen

Unter **Einstellungen → Sicherheit → Passwort ändern** das bisherige Passwort und zweimal das neue Passwort eingeben. Ein anderes Passwort mit 12 bis 256 Zeichen wählen. Über das Netzwerk HTTPS verwenden.

Bei vergessenem Passwort auf dem Server im Installationsverzeichnis ein interaktives Terminal öffnen. Für Docker Compose muss der Dienst `app` laufen. Der folgende Befehl fragt das neue Passwort zweimal verdeckt ab.

```bash
./scripts/reset-password.sh
```

Alternativ direkt im Compose-Projekt `docker compose exec app node scripts/reset-password.mjs` ausführen. Bei einer Installation ohne Docker im Projektverzeichnis als Benutzer der Anwendung mit Node.js 24.22.3 `node scripts/reset-password.mjs` starten. Ein vorhandener Haushalt ist erforderlich. Das Passwort niemals als Argument übergeben. Strg+C bricht die Eingabe ab.

Beide Wege ändern den Passwort-Hash und beenden alle Sitzungen gemeinsam in einer SQLite-Transaktion. Danach im Browser neu laden und erneut anmelden. Die Verbrauchsdaten bleiben erhalten. Nach Wiederherstellung eines älteren Backups kann dessen damaliges Passwort wieder gelten.

## Sammelrechnung prüfen

**Vor dem Aktualisieren** mit der bisherigen Installation `./scripts/backup.sh` ausführen und die Sicherungskennung aufbewahren. Beim ersten Öffnen werden Schema 1 und 2 automatisch auf Schema 3 aktualisiert. Bisherige Vertragsnummern bleiben erhalten, die neue Kundennummer ist zunächst leer. Für die Rückkehr zur alten Anwendung auch die passende Sicherung der vorherigen Version wiederherstellen.

1. Zähler und Verträge anlegen. Bei Verträgen derselben Rechnung den Versorger einheitlich schreiben. Für den Vergleich eigene Ablesungen sowie lückenlose Tarife erfassen.
2. Unter **Abrechnungen → Abrechnung erfassen oder PDF einlesen** manuell starten oder eine PDF auswählen. Die Erkennung läuft lokal im Browser über PDF.js. Nur Text-PDFs bis 5 MiB und 40 Seiten mit unterstütztem Tabellenaufbau sind geeignet. Verschlüsselte Dateien und Bildscans werden nicht unterstützt. Bei abweichendem Format die Positionen manuell eingeben.
3. Pro Medium Vertrag, Zeitraum einschließlich Endtag, Verbrauch, Bruttokosten und berücksichtigte Zahlungen prüfen. Über **Weiteres Medium** zusätzliche Abschnitte anlegen. Die App fasst Abschnitte desselben Versorgers mit gleicher Rechnungsnummer zusammen. Pro Rechnung ist je Vertrag ein Abschnitt vorgesehen.
4. Über **Position** die einzelnen Teilzeiträume mit Verbrauch, Verbrauchskosten netto, Grundkosten netto und Steuersatz erfassen. Beträge in Euro eintragen, keine Einheitspreise. Die Zeiträume dürfen sich nicht überschneiden. Der Endstand kann als gemessen, maschinell geschätzt, vom Versorger übernommen oder unbekannt gekennzeichnet werden.
5. Die Importvorschau kontrollieren und bestätigen. Den erkannten Zahlungsplan nur übernehmen, wenn die Termine und Beträge stimmen. Die PDF selbst wird nicht hochgeladen. Bei Bedarf separat unter Dokumente archivieren. Der Import verändert weder eigene Ablesungen noch Tarife. Rechnungsabschläge werden nicht erneut als Zahlung gebucht.
6. In der gespeicherten Rechnung einen Zeitraum aufklappen. Die Differenz ist jeweils der Rechnungswert abzüglich des eigenen Werts. Bei Mess- oder Tariflücken unterbleibt der vollständige Vergleich. Sind die eigenen Preise bereits brutto und die Position hat einen positiven Steuersatz, bleiben Netto- und Steuervergleich offen. Der errechnete Bruttowert einer Position basiert auf deren Nettobeträgen und Steuersatz. Rundung, zusätzliche Gebühren und unterschiedliche Abgrenzungen können Differenzen verursachen.

Die Texterkennung orientiert sich an deutschen Übersichtszeilen in der Reihenfolge Medium, Zeitraum, Tage, Verbrauch, Einheit und Bruttobetrag. Detailtabellen für Verbrauch, Arbeits- bzw. Mengenpreis und Grundpreis werden über Medium und Zeitraum zugeordnet. Im unterstützten Layout steht der Ablesecode 03 für eine maschinelle Schätzung, 06 für eine Internetablesung und 50 für einen vom Netz- oder Messstellenbetreiber übernommenen Stand. Andere Layouts und Codes müssen manuell geprüft werden. Der Zahlungsplan setzt gleiche Teilbeträge pro Monat voraus. Den zusätzlichen Termin für die nächste Rechnung übernimmt die App bei diesem Layout nicht.

### Zählwerksfaktor und Gasabgrenzung

Der Zählwerksfaktor multipliziert die Differenz nach Berücksichtigung eines Überlaufs. Er gilt für die gesamte Historie des Zählers. Bei einem Faktorwechsel einen getrennten Zähler anlegen. Bei Gas folgen die Umrechnung mit Brennwert und Zustandszahl je Tarif. Ein Endstand zum Tagesende wird als Anfangsstand des Folgetags erfasst.

Für Heizgas lässt sich unter **Zähler → Bearbeiten → Gasverteilung** die saisonale Verteilung einschalten. Die Monatsgewichte Januar bis Dezember in Promille sind 170, 150, 130, 80, 40, 13, 13, 14, 30, 80, 120 und 160. Pro Kalendertag gilt das Monatsgewicht geteilt durch die Monatslänge. Die Gewichte im jeweiligen Messintervall werden auf dessen Gesamtverbrauch normiert. Das ist eine Schätzung ohne Wetterdaten. Für überwiegend gleichmäßigen Gasverbrauch bietet sich die lineare Option an. Die Einstellung betrifft die Abgrenzung zwischen erfassten Ständen. Die Zukunftsprognose bleibt linear.

### Monatliche Abschläge

Unter **Abschlagszahlungen → Abschläge planen** den ersten und letzten Monat einschließlich sowie den Fälligkeitstag wählen. Fällt der Termin auf einen Tag, den der Monat nicht hat, gilt der Monatsletzte. Die Auswahl umfasst höchstens 60 Monate und 500 Einzelzahlungen.

Pro Vertrag den Monatsbetrag in Euro eintragen. Leere Felder bleiben unberücksichtigt. Die Maske ordnet die Verträge nach Strom, Wasser und Gas. Nur Fälligkeiten innerhalb der jeweiligen Vertragslaufzeit werden angelegt. Bei wechselnden Monatssummen zeigt die Vorschau den kleinsten und größten Betrag. Unter **Termine anzeigen** die monatlichen Summen prüfen, dann **Abschläge anlegen** wählen. Bestehende Einträge werden nicht ersetzt.

Neben dem Fälligkeitsdatum markiert **Alle bezahlt** sämtliche Zahlungen dieses Tages gemeinsam. Ein Strich im Kästchen bedeutet, dass ein Teil bereits bezahlt ist. Beim Abwählen erhalten alle Zahlungen des Termins den Status „Geplant“. Erstattungen bleiben unverändert.

In der Liste **Bezahlt** an der jeweiligen Zahlung anhaken. Das entfernt sie aus der ausstehenden Summe. Beim Entfernen des Hakens wird der Status „Geplant“ gesetzt. Das gespeicherte Datum bleibt der Fälligkeitstag. Erstattungen werden separat über **Zahlung** erfasst.

### Individueller Zahlungsplan

Unter **Abschlagszahlungen → Zahlungsplan anlegen** Einzeltermine ergänzen oder einen ersten Termin für bis zu 60 Monate fortschreiben. Bei kurzen Monaten wird der letzte verfügbare Tag gewählt. Jeder Termin, Vertrag und Betrag kann vor dem Speichern verändert werden. Die App bündelt offene Teilbeträge pro Fälligkeitstag. Bei einem bereits belegten Termin desselben Vertrags wird der gesamte neue Plan abgewiesen. Bereits gespeicherte Zahlungen bleiben beim Ändern oder Löschen von Rechnungen erhalten.

## Datenaustausch und API

Für gemeinsame Rechnungen akzeptiert POST /api die Aktion `bill` mit `data.number`, `data.items` und `data.plan`. Die Abschnitte unter `items` enthalten Vertrags-ID, Medium, Zeitraum, Beträge und die Liste `positions`. Eine eigenständige Terminserie verwendet die Aktion `schedule` mit leerer Abschnittsliste. Die Aktion `monthly` verwendet dieselben Felder und prüft zusätzlich die Vertragslaufzeit und Centgenauigkeit. Mit `paymentStatus` wechselt eine Zahlung anhand von `row` (ID) und `data.status` (bisheriger Status) zwischen ausstehend und bezahlt. Mit `paymentDateStatus` wird der gesamte Termin in einer Transaktion aktualisiert. Die Aktion erwartet `data.date`, `data.paid` (Boolean) und `data.payments` mit ID und bisherigem Status (`id`, `status`) aller Zahlungen außer Erstattungen an diesem Termin. Jede Zahlung hat `contract`, `date` und `amount`. Die Feldtypen stehen in lib/billing.ts, die serverseitigen Grenzen in lib/db.ts. Alle Zeilen eines Aufrufs werden gemeinsam übernommen oder verworfen.

Die Aktion `changePassword` erfordert eine gültige Sitzung, das bisherige Passwort im Feld `password` und das neue in `data.newPassword`. Der Notfallreset ist ausschließlich lokal möglich.

GET /api liefert den Anmeldestatus oder bei aktiver Sitzung die Haushaltsdaten einschließlich Dokumentmetadaten und der letzten 100 Änderungen. Enthält persönliche Daten. Der JSON-Export ist keine Vollsicherung. GET /api?document=ID lädt eine Datei. GET /api?health ist öffentlich. POST /api erwartet JSON, passenden Origin und das Sitzungscookie, außer bei setup und login. Sitzungen laufen nach zwölf Stunden ab. Aktionen save und delete verwenden key (meters, readings, contracts, tariffs, invoices, payments), optionale row-ID und data gemäß lib/db.ts. Beispiel für einen Import über Einstellungen mit der Zähler-ID aus dem Export:

```json
[{"meter":1,"date":"2025-04-01","value":"321.5","kind":"Importiert","note":""}]
```

Maximal 500 Zeilen. Ein Fehler verwirft den gesamten Import. Dezimalwerte im JSON als Zeichenkette mit Punkt schreiben. Vorher sichern.

## Sicherung und Wiederherstellung

Nach dem ersten Seitenaufruf im Compose-Betrieb ./scripts/backup.sh ausführen. Kennung aufbewahren. ./scripts/restore.sh KENNUNG stoppt die App nach Bestätigung, prüft HMAC, SQLite und Schema, sichert den aktuellen Stand und startet wieder. Alle Änderungen seit dem gewählten Stand werden zurückgesetzt. Sitzungen sind aus Sicherungen entfernt. Ohne Docker node scripts/storage.mjs backup und bei gestoppter App node scripts/storage.mjs restore KENNUNG verwenden. Nur vertrauenswürdige lokale Sicherungen verwenden.

Für Ausfallschutz data/backups und separat data/config/backup.key verschlüsselt auf ein anderes Medium kopieren. Im Container beispielsweise docker compose cp app:/app/data/backups /sicherer/externer/pfad verwenden. Der Schlüssel ist für die Prüfung erforderlich. Keine automatische Löschung. Sicherungen können persönliche Dokumente enthalten.

## HTTPS

Nur in einem vertrauenswürdigen Netz betreiben. Einen lokalen Reverse-Proxy mit TLS vor 127.0.0.1:3000 setzen, externen Host beibehalten und Uploads auf 8 MiB begrenzen. HTTPS_ONLY=1 und APP_ORIGIN auf die vollständige externe HTTPS-Adresse ohne abschließenden Schrägstrich setzen, dann docker compose up -d. Im Direktbetrieb dieselben Variablen setzen. Das Cookie wird damit nur über HTTPS gesendet.

## Prüfung und Bilder

npm run check, npm test, npm run build, npx playwright install chromium und node scripts/smoke.mjs. Der Browserlauf startet einen isolierten Produktionsserver auf Port 3976 und erzeugt synthetische Testdaten in einem temporären Verzeichnis. Alternativ CHROMIUM auf einen installierten Chromium-Browser setzen.

[Desktop](docs/dashboard1280.png) · [Smartphone](docs/dashboard375.png)
