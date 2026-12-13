# Sicherheit

Nur für vertrauenswürdige lokale Netze. Keine öffentliche Freigabe. TLS und Zugriffskontrolle am Proxy einrichten. Keine privaten Daten, Logs, Exporte, Schlüssel oder Sicherungen in Issues aufnehmen. Schwachstellen dem Betreiber vertraulich melden. Es gab noch kein unabhängiges Sicherheitsaudit.

Wer Zugriff auf den Docker-Dienst oder Schreibzugriff auf die Datenbank hat, kann das Zugangspasswort ohne das bisherige Passwort zurücksetzen. Serverzugang, Docker-Berechtigungen und Sicherungen entsprechend schützen. Bei Wiederherstellung einer älteren Sicherung nach einem Sicherheitsvorfall das Passwort erneut wechseln, um auch wiederhergestellte Sitzungen zu widerrufen.
