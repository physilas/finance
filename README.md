# KAPITAL

Ein kompaktes Idle-Spiel für das iPhone. Privatvermögen → Holding → Bank und Versicherung. Keine Aktien, keine Server, keine externen Bibliotheken.

## Spielen

GitHub Pages: **https://physilas.github.io/finance/**

1. In Safari auf dem iPhone öffnen.
2. Teilen → **Zum Home-Bildschirm** → Hinzufügen.
3. Die installierte App einmal **online öffnen**. In den Einstellungen muss **Offline bereit** erscheinen.
4. Danach ohne Internet spielen. Vor dem Flug am besten kurz im Flugmodus erneut öffnen.

Der Rahmen ist auf den Bildschirm fixiert. Zoom ist deaktiviert, nur der Inhalt scrollt. Automatische Speicherung plus drei manuelle Speicherplätze mit Laden und Datei-Export stehen in den Einstellungen zur Verfügung. Manuelle Speicherplätze bleiben bei einem neuen Spiel erhalten. Beim Laden wird Offline-Fortschritt seit dem Speicherzeitpunkt berechnet. Safari und die installierte Web-App können getrennte Speicher haben: Zum Wechseln Backup exportieren/importieren. Das Löschen von Website-Daten kann alle Spielstände entfernen.

## Klein anfangen

Du beginnst mit **25.000 € Privatvermögen und keinen Unternehmen**. Dein Job liefert 2.400 €/Spielmonat. Nach 1.500 € Lebenshaltung und fiktiver Einkommensteuer bleiben zunächst 675 €/Monat.

1. Holding für 500 € gründen.
2. Privatkapital in die Holding einzahlen.
3. Eine kleine Bank mit 20.000 € Eigenkapital oder Versicherung mit 10.000 € starten. Das Kapital wird übertragen und bleibt in deiner Gruppe.
4. Gewinne reinvestieren, eine zweite Firma aufbauen und später größere Anlagen kaufen.

Die Startbank hat 18 Konten, 90.000 € Einlagen und 70.000 € Kredite. Die Versicherung beginnt mit 21 Verträgen. Fixkosten und Marketingmöglichkeiten wachsen mit der Betriebsgröße. Die Gründungsgrenzen sind Spielregeln. Bestehende Spielstände der ersten Version werden erhalten; für den kleinen Einstieg **Einstellungen → Neues Spiel** wählen.

Marketing kauft zusätzliche Reichweite und neue Kunden, statt nur einen winzigen Prozentsatz auf den vorhandenen Bestand aufzuschlagen. Der Nutzen nimmt je zusätzlichem Euro ab; die Kampagnenkapazität wächst mit der Unternehmensgröße. Preise, Zinsangebote, Konjunktur, Zielgruppe, Marktsättigung und Kapital beeinflussen die Abschlüsse. Das volle Budget bleibt eine laufende Ausgabe. Unter Startbedingungen liefert die kleine Versicherung mit 50 €/Monat ungefähr 0,6 und mit 100 €/Monat ungefähr 1 neuen Nettovertrag pro Monat. Unter dem Regler steht die aktuelle Monatsprognose einschließlich des Werbeanteils. Großes Marketingbudget kann weiterhin Verluste verursachen.

Regler wirken bereits beim Ziehen auf die Kennzahlen. Marketing ist in 1-€-Schritten, Prämien und Rückversicherung in 1-Prozentpunkt-Schritten einstellbar; Bankzinsen erlauben 0,01 Prozentpunkte. Simulationsschritte verändern das Datenmodell; die UI aktualisiert anschließend nur geänderte Texte und Werte. Regler, Fokus und Scrollcontainer bleiben bestehen. Während des Scrollens werden zusätzliche Ansichtsänderungen bis zum Ende der Geste gesammelt. Zahlenformatierer werden wiederverwendet; durchgehende JavaScript-Zahlenanimationen entfallen.

## Tempo

Standard: 5 echte Sekunden = 1 Spielstunde, 1 echte Stunde = 1 Spielmonat. 8 Stunden Abwesenheit ergeben 8 Spielmonate. Einstellbar auf 4× und 12×. Pause stoppt auch Offline-Fortschritt.

Beim Öffnen wird dieselbe deterministische Simulation stundenweise nachgeholt, einschließlich Risiken, Monatsabschlüssen und Steuern. Maximal 7 echte Tage beziehungsweise 14 Spieljahre pro Rückkehr. Zusätzliche Zeit verfällt; das Limit steht auch im Spiel. Keine Hintergrundverbindung erforderlich. Gerätezeit wird verwendet; zurückgestellte Uhren erzeugen keinen negativen Fortschritt.

## Simulation

- **Getrennte Bilanzen:** Privatvermögen, eigenes Holdingvermögen und zwei separat zu gründende Unternehmen. Beteiligungen werden im Gesamtvermögen einmal gezählt. Kundeneinlagen und Schadenreserven sind Verbindlichkeiten.
- **Bank:** Einlagenwettbewerb, Kontogebühren, Zinskosten, Marketing, Kreditnachfrage, feste Kreditjahrgänge mit Tilgung, ratingabhängiges Risiko, Kapitalbindung, Notfallrefinanzierung. Neue Einstellungen ändern bestehende Kredite nicht.
- **Versicherung:** Kfz, Wohnen, Gewerbe; Poisson-Schadenhäufigkeit, lognormalverteilte Schadenhöhen, korrelierte Katastrophen, inflationäre Schadenkosten, zeitversetzte Abwicklung, Quotenrückversicherung, risikobasierter Kapitalbedarf und Nachfrage mit Marktsättigung.
- **Anleihen:** Fünf fiktive Emittenten, drei fiktive Ratingagenturen, laufende Kupons, Barwertbewertung, Zinsrisiko, bonitätsabhängige Ausfälle mit 40 % Recovery und Rückzahlung bei Fälligkeit. Emittentenausfälle betreffen sämtliche gehaltenen Positionen desselben Emittenten. Der Markt bildet danach neue Emissionen ab.
- **Immobilien:** Wohnhaus und Gewerbehalle mit Leerstand, laufenden Mieten, Instandhaltung, Marktwertänderungen und Transaktionskosten.
- **Projekte:** Bauphase, Verzögerungen, Mehrkosten, konjunkturabhängige Erträge, sinkender Restwert, begrenzte Laufzeit und 20 % Endauszahlung.
- **Makroökonomie:** Gemeinsame Zins-, Inflations-, Wachstums-, Immobilien- und Kreditstresszyklen. Monatsabschlüsse trennen Erträge von Einlagen, Tilgungen und Reserveauszahlungen.
- **Analyse:** Renditevergleich über annualisierte interne Zinsfüße mit Kaufkosten, erwarteten Anleiheausfällen und Projekt-Restwerten. Ein Stresstest zeigt Kapital und Solvenz nach einem gemeinsamen Zins-, Immobilien-, Kredit- und Großschadenschock, ohne den Spielstand zu verändern.
- **Spielsteuern:** 24 % Unternehmenssteuer, 25 % private Einkommensteuer, Verlustvorträge, 2 % Konzern-Dividendensteuer, 25 % Ausschüttungssteuer an privat. Privatverbrauch 1.500 €/Monat, Job 2.400 €/Monat, Holdingkosten bei aktivem Geschäft 25 bis 600 €/Monat je nach Größe. Bewusst fiktive, vereinfachte Regeln.

Kein automatischer Kapitaltransfer oder Rettung durch die Holding. Zahlungsunfähigkeit oder negatives Eigenkapital kann zur Abwicklung einer Tochter führen. Bedienhinweise und Modellbeschreibung stehen im Spiel in den Einstellungen.

## Lokal entwickeln

Node.js 20.11+ genügt, `npm install` ist nicht nötig.

```sh
npm start
npm test
```

Öffnen: http://localhost:4173/finance/

`npm run test:browser` prüft mit lokal installiertem Playwright den vollständigen Update-Ablauf gegen einen Testserver mit mehreren Releases: Startprüfung, manuelle Suche, Wiederverbinden, Installation ohne Internet, Erhalt von Spielstand und Speicherplätzen sowie Wiederherstellung nach fehlgeschlagenem Download. Alternativ wählen `PLAYWRIGHT_MODULE` und `CHROME_PATH` eine vorhandene Playwright-Installation und Browser-Binärdatei. Diese Werkzeuge sind nur für den Test erforderlich.

`npm run test:ui` prüft mobile Ansichten, Kennzahlen bereits vor dem Loslassen der Regler, beständige DOM-Knoten und Fokus, eine gehaltene Ziehgeste über mehrere Spielticks sowie Scrollen bei laufender Simulation. Der Interaktionstest drosselt die Browser-CPU auf ein Sechstel und erfasst lange blockierende Aufgaben.

Die Dateien im Repository-Root können direkt von GitHub Pages aus dem Hauptbranch veröffentlicht werden. Alle Asset-Pfade sind relativ und funktionieren im Projekt-Unterverzeichnis. `.nojekyll` verhindert Jekyll-Verarbeitung.

Service Worker cacht die vollständige App. Bei neuen Releases die Cache-Version in `sw.js` erhöhen. Die App prüft beim Start, beim Zurückkehren in den Vordergrund und nach Wiederherstellen der Verbindung automatisch auf Updates. Vordergrundprüfungen sind auf einmal pro Minute begrenzt; der dauerhaft sichtbare Knopf **Einstellungen → Nach Updates suchen** prüft jederzeit manuell. Ohne Verbindung wird keine Prüfung gestartet.

Eine gefundene Version wird vollständig vorgeladen; der Knopf wechselt zu **Update installieren**. Erst nach Antippen wird der aktuelle Spielstand gesichert und die App neu geladen. Manuelle Speicherplätze bleiben erhalten. Bei einem Speicherfehler wird die Installation gestoppt, damit der aktuelle Fortschritt vorher exportiert werden kann. Neue Versionen werden gemeinsam aktiviert, damit Oberfläche und Simulationsmodell zusammenpassen. Sowohl die Worker-Prüfung als auch das Laden neuer App-Dateien umgehen den HTTP-Cache.
