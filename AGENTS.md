Lokale Einzelinstanz. Keine Nutzdaten einchecken. Änderungen an der Berechnung mit Grenzfällen testen. TASKS.md nach jeder Phase pflegen.

Versionsschema für alle künftigen Veröffentlichungen
- Alpha erhält X.Y.Z-alpha, Beta X.Y.Z-beta und Stable X.Y.Z ohne Zusatz.
- Maßgeblich ist package.json. Paket-Lockdatei, Compose-Image, aktuelle Dokumentation und Git-Tag müssen übereinstimmen. Alpha und Beta auf GitHub als Pre-Release kennzeichnen.
- Vor der Veröffentlichung npm test ausführen. Veröffentlichte Tags nicht verschieben.
