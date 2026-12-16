# KAPITAL

Ein kompaktes Idle-Spiel für das iPhone. Privatvermögen → Holding → Bank und Versicherung. Keine Aktien, keine Server, keine externen Bibliotheken.

## Spielen

GitHub Pages: **https://physilas.github.io/finance/**

1. In Safari auf dem iPhone öffnen.
2. Teilen → **Zum Home-Bildschirm** → Hinzufügen.
3. Die installierte App einmal **online öffnen**. In den Einstellungen muss **Offline bereit** erscheinen.
4. Danach ohne Internet spielen. Vor dem Flug am besten kurz im Flugmodus erneut öffnen.

Der Rahmen ist auf den Bildschirm fixiert. Zoom ist deaktiviert, nur der Inhalt scrollt. Automatische Speicherung plus drei manuelle Speicherplätze mit Laden und Datei-Export stehen in den Einstellungen zur Verfügung. Manuelle Speicherplätze bleiben bei einem neuen Spiel erhalten. Beim Laden wird Offline-Fortschritt seit dem Speicherzeitpunkt berechnet. Safari und die installierte Web-App können getrennte Speicher haben: Zum Wechseln Backup exportieren/importieren. Das Löschen von Website-Daten kann alle Spielstände entfernen.

Beim Start erscheint sofort eine Ladeansicht. Längere Offline-Zeiten werden in kurzen Abschnitten mit Fortschrittsanzeige berechnet, damit die App auch bei 60× bedienbar bleibt. Erst die abgeschlossene Berechnung wird gespeichert. Nach zehn Sekunden lassen sich die unveränderten gespeicherten Daten sichern oder das Spiel ohne Offline-Zeit pausiert öffnen. Auch bei einem Fehler beim Laden der Spielmodule bleiben Sicherung und erneutes Laden erreichbar. Fehlen die vom System entfernten Offline-Dateien, lädt die App die Startseite mit Internet neu; ohne Verbindung zeigt sie einen Hinweis zum erneuten Öffnen.

Die Update-Suche startet bereits in der HTML-Seite, unabhängig vom Laden der Spielmodule und vom Offline-Fortschritt. Im Fehlerbildschirm bleibt **Update suchen und neu laden** auch bei einem defekten Startmodul erreichbar. Netzwerkanfragen haben Zeitgrenzen; bei einem Hänger wird die Update-Schaltfläche wieder freigegeben. Die Installation erkennt den Abschluss sowohl am Controllerwechsel als auch an der Aktivierung des Workers. Auch Laufzeitfehler öffnen die Wiederherstellung und stoppen weitere automatische Speicherungen. Ein teilweise entfernter Offline-Cache wird beim nächsten Online-Start vollständig wiederhergestellt; bei nicht verfügbarem Cache Storage kann das Spiel weiterhin über das Netz laden.

Vor dem Neuladen wird zusätzlich geprüft, ob die Seite tatsächlich vom neuen Worker kontrolliert wird. Bleibt die Browsernavigation aus, wird die Schaltfläche wieder freigegeben und die App zeigt den Hinweis zum Schließen und erneuten Öffnen. Die erste erfolgreiche Offline-Installation wird nicht als weiteres Update angeboten. Diese Fälle werden mit absichtlich blockierten Ereignissen und einem unterdrückten Neustart geprüft. WebKit testet Offline-Starts bei unterbrochener Serververbindung, weil Playwrights Offline-Schalter dort selbst lokale Worker-Antworten blockiert.

## Klein anfangen

Du beginnst mit **25.000 € Privatvermögen und keinen Unternehmen**. Dein Job liefert 2.400 €/Spielmonat. Nach 1.500 € Lebenshaltung und fiktiver Einkommensteuer bleiben zunächst 675 €/Monat.

1. Holding für 500 € gründen.
2. Privatkapital in die Holding einzahlen.
3. Eine kleine Bank mit 20.000 € Eigenkapital oder Versicherung mit 10.000 € starten. Das Kapital wird übertragen und bleibt in deiner Gruppe.
4. Gewinne reinvestieren, eine zweite Firma aufbauen und später größere Anlagen kaufen.

Neue Banken und Versicherungen starten ohne Kunden und ohne Mitarbeiter. Die Bank erhält 20.000 €, die Versicherung 10.000 € Eigenkapital. Die ersten Anfragen liegen auf deinem Schreibtisch; alle Abschlüsse und Kampagnen startest du selbst, bis du Arbeit delegierst. Fixkosten und Marketingmöglichkeiten wachsen mit der Betriebsgröße. Die Gründungsgrenzen sind Spielregeln. Bestehende Spielstände der ersten Version werden erhalten; für den kleinen Einstieg **Einstellungen → Neues Spiel** wählen.

Marketing wird als einzelner Auftrag mit Kanal, Zielgruppe, Laufzeit und Gesamtbudget geplant. Erst der Start belastet die Kasse einmalig. Über die Laufzeit entstehen Interessenten; Kundengewinnung und Vertragsabschluss bleiben separate Arbeitsschritte. Die Marketingregler sind Budgetentwürfe und geben allein kein Geld mehr aus. Bestandsverträge laufen mit ihren Konditionen weiter; Kundenanfragen und offene Aufgaben warten ohne Verfall auf eine Entscheidung.

Der **Schreibtisch** von Bank und Versicherung lässt sich nach Aufgabenart und Bearbeitungsstand filtern und nach Kunden oder Vorgängen durchsuchen. Die Filter sind kombinierbar; eine Trefferzahl zeigt die angezeigten und gesamten offenen Vorgänge. Die Auswahl bleibt während der Sitzung je Unternehmen erhalten, auch beim Öffnen und Bearbeiten eines Vorgangs. Laufende Änderungen aktualisieren die Treffer, ohne den Fokus im Suchfeld zu verlieren. **Filter zurücksetzen** zeigt wieder alle Vorgänge.

Aktionen wie das Ablehnen einer Anfrage, Einstellen von Personal oder Speichern eines Führungsauftrags erhalten die Scrollposition im jeweiligen Bildschirm. Beim Wechsel von einer Liste in eine Detailansicht und zurück wird die vorherige Listenposition wiederhergestellt. Direkte Ablehnungen auf dem Schreibtisch aktualisieren die bestehende Ansicht einschließlich ihrer Filter. Nach dem Schließen beginnt eine neu geöffnete Ansicht wieder oben.

Bei Versicherungsanfragen und Verlängerungen stehen Versicherungssparte und **Schadenseinschätzung in Prozent des Durchschnitts** direkt in der Vorschau auf dem Schreibtisch. Dort kannst du eine Anfrage direkt ablehnen oder einen Vertrag auslaufen lassen. Laufend bearbeitete Anfragen müssen zuvor geöffnet und ausdrücklich zur Chefsache gemacht werden.

Regler wirken bereits beim Ziehen auf die Kennzahlen. Marketing ist in 1-€-Schritten, Prämien und Rückversicherung in 1-Prozentpunkt-Schritten einstellbar; Bankzinsen erlauben 0,01 Prozentpunkte. Simulationsschritte verändern das Datenmodell; die UI aktualisiert anschließend nur geänderte Texte und Werte. Regler, Fokus und Scrollcontainer bleiben bestehen. Während des Scrollens werden zusätzliche Ansichtsänderungen bis zum Ende der Geste gesammelt. Zahlenformatierer werden wiederverwendet; durchgehende JavaScript-Zahlenanimationen entfallen.

## Dein Leben und deine Bank führen

Auf **Vermögen → Dein Weg** oder über die Privatkarte öffnet sich **Dein Leben**. Du wählst ein persönliches Ziel, Vollzeitjob (anfangs 2.400 €/Monat), Teilzeit (halbes aktuelles Vollzeitgehalt) oder Jobausstieg und einen Lebensstandard von 1.500, 2.400 oder 4.000 €/Monat. Ein Holdinggehalt bis 10.000 €/Monat wird nur aus vorhandener Holdingkasse gezahlt. Unter **Beruf & Gehalt** entwickelst du deine persönliche Karriere.

Das persönliche Zuhause kostet zu Beginn 120.000 € plus 2,5 % Kaufkosten; der Preis folgt dem Immobilienmarkt. Es zählt als eigene Immobilie zum Privatvermögen, liefert keine Miete und erhöht die Lebenshaltung um 250 €/Monat. Es kann über das Privatportfolio wieder verkauft werden. Finanzielle Unabhängigkeit erfordert sechs abgeschlossene Monate in Folge, in denen tatsächlich erhaltene Anlagen- und Holdingeinkünfte nach gebuchter Steuer die Lebenshaltung decken, sechs Monate private Liquiditätsreserve und keinen Job. Verkäufe und Jobeinkommen zählen nicht als unabhängiges Einkommen. Frühere Erfolge bleiben in deiner Geschichte stehen, auch wenn sich deine aktuelle Lage ändert.

**Holding → Führungsteam:** Je zwei Kandidaten für Kredit-, Risiko- und Finanzvorstand mit unterschiedlichen Gehältern und Fähigkeiten. Pro Fachgebiet ist eine Person möglich, zur Einstellung müssen drei ihrer Monatsgehälter in der Holding liegen. Kreditvorstände verbessern das Standard-Neugeschäft und können große Kredite nach deinen Grenzen bewilligen. Risikovorstände senken das Risiko neuer Standardkredite und verbessern Krediteinschätzungen. Finanzvorstände verbessern neue Kreditkonditionen der Holding und können bis zu 50 % positiver Bank-Monatsgewinne unter Einhaltung deiner Kapital- und Liquiditätsgrenzen einsammeln. Fachkenntnis steigt mit der Erfahrung. Nicht bezahlte Gehälter werden Aufwand und Holdingverbindlichkeit; bei mehr als drei offenen Monatsgehältern tritt das Team zurück. Die Gehaltsschuld wird aus späteren Mitteln weiter beglichen.

**Bank → Kreditausschuss:** Bereits zur Gründung kommt ein konkreter Firmenkreditantrag. Jeden Spielmonat entsteht höchstens ein weiterer, maximal drei bleiben offen. Akten enthalten Vorhaben, Laufzeit, Sicherheiten, geschätzte Risikospanne und ein Konkurrenzangebot. Eine einmalige bezahlte Prüfung und erfahrene Vorstände verbessern die Einschätzung. Du kannst normal bewilligen, gegen zusätzliche Sicherheiten günstiger finanzieren, einen höheren Zins verlangen oder ablehnen. Kunden können Gegenangebote ablehnen. Bewilligte Kredite binden echte Bankliquidität und Kapital; Zinsen und Tilgung laufen auf dem eigenen Kreditbestand. Die Bank muss danach mindestens 14,5 % Kapitalquote, 100 % Liquidität und 20 % Einlagen als Kassenpuffer halten. Der angezeigte Monatsbeitrag ist eine Schätzung vor Betriebskosten und Steuern.

Sechs wiederkehrende Firmenkunden entwickeln Vertrauen. Bewilligungen und Rückzahlungen helfen, Absagen und gescheiterte Rettungen schaden; Vertrauen beeinflusst Folgeanfragen und akzeptierte Konditionen. Zwei Rivalen passen ihre Zinsofferten monatlich an und gewinnen abgelehnte Geschäfte. Sie simulieren in diesem Ausbau den Wettbewerb um Anfragen, keine eigenen vollständigen Bilanzen.

Ein gefährdeter Firmenkredit wartet im Ausschuss auf Umschuldung (15 % Forderungsverzicht, 20 % weniger Zins), Rettung mit 20 % Zusatzkapital oder Verwertung der Sicherheiten. Bis zur Entscheidung ruhen Zins und Tilgung, das Kapital bleibt gebunden. Eine Rettung verlängert um zwölf Monate; ein späterer erneuter Ausfall wird automatisch abgewickelt. Offene Anträge und Krisenentscheidungen verfallen offline nicht. Automatische Bewilligungen erfolgen monatlich nur mit Kreditvorstand und innerhalb aller gesetzten Grenzen.

**Bank → Eigenes Kreditprodukt:** Name, Zielgruppe, Laufzeit und Sicherheiten bestimmen das künftige Standardgeschäft. Gewerbe erhöht Nachfrage und Risiko, Immobilien senken das Risiko. Höhere Sicherheiten senken Nachfrage, Risiko und Kapitalbindung. Laufzeiten verändern Kapitalrückfluss und Zinsbindung. Bereits bestehende Jahrgänge behalten die bei Abschluss geltenden Bedingungen.

**Holding → Finanzierung:** Kredite ab 5.000 € in 1.000-€-Schritten, bis zu zwölf Verträge. Die zusätzliche Kreditlinie beträgt 60 % des Konzern-Eigenkapitals ohne Privatvermögen abzüglich bestehender Holdingschulden. Feste Kredite laufen 36 Monate zum anfänglichen Leitzins plus 3,5 Prozentpunkten, variable 24 Monate zum aktuellen Leitzins plus 2,5 Prozentpunkten; Finanzvorstände senken den Aufschlag. Abschlusskosten: 1 %. Zins und gleichmäßige Tilgung fließen laufend ab, drei Monatsraten bleiben für Kapitaltransfers und Anlagenkäufe gebunden. Offene Raten oder Schulden über 90 % des Konzern-Eigenkapitals sperren weitere Kredite und diese Kapitalabflüsse. Unbezahlte Zinsen werden der Schuld zugeschlagen; spätere Liquidität begleicht offene Raten automatisch. Vollständige vorzeitige Rückzahlung ist möglich. Kreditaufnahme und Tilgung sind keine Erträge oder Betriebskosten.

Spielstände der Versionen 1, 2 und 3 werden auf Version 4 migriert. Vorhandene Kunden, Reserven und bestehende Rückversicherungsdeckung bleiben erhalten. Bis zu 250 bisherige Konten bzw. Versicherungspolicen werden ohne Bilanzänderung als Einzelverträge dargestellt; ein größerer Restbestand bleibt zusammengefasst. Bestehendes Kapital, Anlagen und Kreditbestände bleiben erhalten; Team, Delegation und Fremdfinanzierung starten ohne Verpflichtungen. Der erste neue Kreditantrag wird kostenlos bereitgelegt. Alle neuen Systeme laufen in derselben deterministischen Online-/Offline-Simulation.

## Tarifstufen, CEO-Aufträge und Ausschüttungen (v1.6)

Unter **Versicherung → Personal → Führungskraft → Führungsauftrag** lassen sich bis zu acht Tarifstufen mit aufsteigenden Obergrenzen des Schadensprofils anlegen. Jede Stufe bestimmt Prämie und Selbstbeteiligung. Die letzte Obergrenze ist das maximale automatisch annehmbare Profil; höhere Profile bleiben für dich liegen. Die Schaltfläche **Beispiel 85 / 99 / 109 %** setzt die besprochenen drei Stufen ein: bis einschließlich 85 % Profil mit 125 % Prämie ohne Selbstbeteiligung, darüber bis 99 % mit 125 % Prämie und 500 € Selbstbeteiligung, darüber bis 109 % mit 130 % Prämie und 500 € Selbstbeteiligung. 500 € Selbstbeteiligung bedeuten **zehn Prozentpunkte** Prämiennachlass, also effektiv 115 % bzw. 120 %. Neue Jahresprämien werden auf Cent gerundet. Bestehende Vertragsprämien bleiben unverändert.

Geschäftsleitungen können zusätzlich pro Tarifstufe eine Solvenz nach Abschluss vorgeben. Ein leeres Feld verwendet das Basislimit. Alle Führungskräfte in der Berichtskette müssen das Profil zulassen; bei mehreren Vorgaben gelten die höhere Prämie, die höhere Selbstbeteiligung und das höchste zutreffende Solvenzlimit. Auch gesetzte Kredit-, Investment-, Schaden- und Kapitalgrenzen bleiben wirksam.

Vorbereitete Aufträge, die nur wegen fehlender Entscheidungsrechte, Solvenz, Liquidität oder anderer Grenzen zurückgestellt wurden, werden **jede Spielstunde erneut geprüft**, auch offline. Sobald alle Voraussetzungen erfüllt sind, führt das zuständige Team sie ohne erneute Bearbeitungszeit aus. **Diesen Vorgang bei mir behalten / Zur Chefsache machen** reserviert einen Vorgang dagegen ausdrücklich für dich. Erst **An die Organisation zurückgeben** erlaubt dem Team die weitere Bearbeitung. Die Oberfläche zeigt den Grund der automatischen Zurückstellung an.

Versicherungs-Geschäftsleitungen haben einen optionalen Liquiditätsauftrag für freigegebene Schäden. Bei fehlender Kasse werden Investmentmitarbeiter mit Anlagenverkäufen beauftragt. Du begrenzt den gesamten verkauften Anlagenwert je Schaden, erlaubst nur Anleihen oder auch Immobilien/Projekte und legst einen Kassenpuffer fest. Erst tatsächliche Verkäufe liefern Liquidität; danach nimmt das Auszahlungsteam den Vorgang automatisch wieder auf. Eine als Chefsache reservierte Auszahlung hält auch ihre automatischen Verkaufsaufträge an. Verkaufskosten und gebundene Unternehmenspuffer bleiben berücksichtigt. Die zusätzliche Wiederanlage-Automatik kann überschüssige Liquidität durch das Investmentteam in Nordbund-Anleihen zu je 10.000 € investieren lassen, sofern Kassenpuffer, ausstehende Schäden, Investmentbudget und Solvenz dies zulassen. Beide Funktionen starten ausgeschaltet und benötigen passende Mitarbeiter und delegierte Rechte in der ganzen Führungskette.

Unter **Holding → Regelmäßige Ausschüttungen** oder im Arbeitsplatz einer Tochter werden Ausschüttungspläne für **Bank → Holding**, **Versicherung → Holding** und **Holding → Privat** gepflegt. Möglich sind monatliche, quartalsweise und jährliche Ausführungen als fester Bruttobetrag, als Anteil des Periodenergebnisses oder als Anteil der innerhalb der Puffer frei verfügbaren Kasse. Das Periodenergebnis ist nach Unternehmenssteuer; bei der Holding zählen auch im Zeitraum netto empfangene Ausschüttungen der Töchter dazu. Am selben Abschluss zahlen erst die Töchter, dann die Holding. Dividendensteuern werden genau einmal verbucht (2 % an die Holding, 25 % an privat). Bruttobeträge werden auf volle Euro abgerundet.

Jeder Ausschüttungsplan hält eine einstellbare Mindestkasse und die vorhandenen Kreditpuffer ein. Die Bank berücksichtigt zusätzlich Kapitalquote und Liquidität, die Versicherung ihre Ausschüttungs-Solvenz (mindestens 150 %). Fehlt Spielraum, wird nur der verfügbare Teil gezahlt; nicht ausgezahlte Wunschbeträge werden keine Schulden. Speichern startet Turnus und Ergebnissammlung neu. Diese ausdrücklich eingerichteten Daueraufträge laufen auch ohne Personal. Ein Bankplan ersetzt die frühere 50-%-Automatik des Finanzvorstands.

Spielstände aus v1.5 werden auf Schema 5 migriert, ohne Mitarbeiter, Verträge, Reserven oder laufende Arbeit neu anzulegen. Die bisherigen Annahmeeinstellungen bleiben über Standardwerte erhalten, CEO-Liquiditätsautomatiken und Ausschüttungspläne sind zunächst aus. Alte eindeutig zur Chefsache gemachte Vorgänge bleiben bei dir. Neue Regeln wirken bei künftigen Entscheidungen und Vertragsverlängerungen.

## Bewerbungen und Kennenlernen (v1.7)

Unter **Bank / Versicherung → Personal** zeigt jede Bewerbung die bisherige Berufserfahrung in Jahren nach Branchen und Tätigkeitsfeldern, etwa Bankwesen, Versicherungen, Marketing oder Kapitalanlage. Diese Angaben beschreiben die Zeit vor der Einstellung; die Erfahrung im eigenen Unternehmen wird separat geführt.

Für sämtliche Arbeitsbereiche sowie Fachwissen, Vertrieb und Führung siehst du zunächst Einschätzungen als Spannen auf einer Skala von 0 bis 100. Passende Berufserfahrung verkleinert die anfängliche Unsicherheit. Ab der Einstellung verengen sich die Spannen über genau zwölf Spielmonate bis zum tatsächlichen aktuellen Wert. Fortbildungen und Lernen im Betrieb entwickeln die Fähigkeiten weiterhin. Die erste Einschätzung bleibt beim Öffnen, Einstellen, Umverteilen und Neuladen stabil; auch Offline-Zeit zählt zum Kennenlernen.

Bestehende Spielstände werden auf Schema 6 migriert. Mitarbeiter, echte Fähigkeiten, Gehälter, Verträge und Aufträge bleiben erhalten. Die frühere Beschäftigungsdauer wird aus den gespeicherten Erfahrungsmonaten abgeleitet; fehlende frühere Berufsverläufe werden einmalig ergänzt.

## Deine persönliche Karriere (v1.8)

Unter **Dein Leben → Beruf & Gehalt** siehst du deinen externen Arbeitgeber, dein Jobeinkommen vor Spielsteuer, Berufserfahrung und persönliche Fähigkeiten in Fachwissen, Kommunikation und Führung. Diese Fähigkeiten gehören dir selbst. Jede in Vollzeit gearbeitete Spielmonat bringt einen Monat Erfahrung und 0,5 Punkte in der zur Stelle passenden Fähigkeit; Teilzeit jeweils die Hälfte. Ohne Job wächst die Berufserfahrung nicht.

Sechs jederzeit einsehbare Stellen führen von der Sachbearbeitung (2.400 €) über Kundenberatung (3.000 €), Finanzanalyse (3.600 €) und Seniorberatung (4.800 €) bis zur Teamleitung (6.200 €) und Bereichsleitung (8.000 € monatliches Vollzeit-Einstiegsgehalt). Jede Stelle zeigt ihre Voraussetzungen und die noch fehlenden Fähigkeiten oder Erfahrungsmonate. Ein Wechsel wirkt sofort und setzt das Vollzeitgehalt auf das ausgewiesene Einstiegsgehalt, auch bei einem Wechsel in eine geringer bezahlte Stelle. Teilzeit bleibt Teilzeit; beim Wiedereinstieg ohne Job beginnst du in Vollzeit.

Vier persönliche Fortbildungen kosten einmalig 700 bis 4.500 € aus deiner Privatkasse. Sie verbessern Fachwissen, Kommunikation oder Führung; das Managementprogramm entwickelt mehrere Fähigkeiten. Du kannst einen Kurs gleichzeitig absolvieren und bis zu 100 Punkten wiederholen. Kurse laufen bei vollem Jobeinkommen über 540 bis 1.440 Spielstunden. Teilzeit beschleunigt das Lernen auf das 1,5-Fache, ein Jobausstieg auf das Doppelte. Ein laufender Kurs passt sein Tempo beim Arbeitszeitwechsel an. Kosten werden beim Start gebucht, Fähigkeiten erst beim Abschluss. Fortschritt funktioniert online und offline gleich und hält bei Spielpause an.

Nach drei gearbeiteten Monaten in deiner Stelle kannst du erstmals Gehalt verhandeln, danach frühestens alle sechs Spielmonate. Weitere Fähigkeiten im Schwerpunkt und mehr Berufserfahrung bestimmen den konkret angezeigten Gehaltsschritt, bis zu 25 % über dem Einstiegsgehalt. Ein Jobwechsel beginnt eine neue dreimonatige Einarbeitung. Beim Wechsel zwischen Vollzeit, Teilzeit und Jobausstieg bleibt dein erreichtes Vollzeitgehalt erhalten. Das tatsächliche Jobeinkommen fließt stundenweise in deine private Kasse, wird im Monatsabschluss besteuert und zählt weiterhin nicht zur finanziellen Unabhängigkeit.

Erste Fortbildung, erster Stellenwechsel und erste Gehaltserhöhung erscheinen in deiner Geschichte. Bestehende Spielstände werden auf Schema 7 übernommen: Kassen, bisheriges Jobeinkommen, Holdinggehalt, Unternehmen und Historie bleiben erhalten. Die persönliche Entwicklung beginnt mit Grundfähigkeiten und ohne rückwirkend zugeschriebene Erfahrung oder laufende Verpflichtungen.

## Kreditregeln für Bankteams (v1.9)

Unter **Bank → Personal → Führungskraft → Führungsauftrag** kannst du eine **Mindestmarge X** in jährlichen Prozentpunkten festlegen. Die Marge ist der angebotene Kreditzins abzüglich des erwarteten jährlichen Verlusts nach Sicherheiten, vor Refinanzierung, Betriebskosten und Steuern. Der Verlust berücksichtigt die Ausfallwahrscheinlichkeit, die im Modell erzielbare Verwertung der Sicherheiten und die aktuelle Wirtschaftslage. Bei Einzelkrediten zählt die fachliche Bearbeitung; bei Firmenkrediten wird vorsichtig die obere aktuelle Risikoschätzung verwendet. Ein Kredit wird nur automatisch angenommen, wenn seine Marge **größer als X** ist. Ein leeres Feld deaktiviert die Margenprüfung.

Die Risikogrenze kann als harte Obergrenze gelten oder bei ausreichender Mindestmarge höhere Risiken erlauben. Zusätzlich besicherte Angebote werden je nach Auftrag nie, falls nötig oder immer geprüft. Dabei zählen sowohl die höhere Besicherung und das geringere Ausfallrisiko als auch der um 0,4 Prozentpunkte niedrigere Zins. Ohne ausdrücklichen Bedarf bleibt das ursprüngliche Angebot erhalten. Firmenkunden müssen zusätzliche Sicherheiten tatsächlich anbieten können.

Erfüllt keine erlaubte Variante die Risiko- und Margenregeln, wird der Kredit wahlweise automatisch abgelehnt oder dir vorgelegt. Alle Führungskräfte in der Berichtskette müssen die gewählten Konditionen erlauben. Verlangt eine von der Verletzung betroffene Führungskraft deine Prüfung, bleibt der Vorgang bei dir. Ein Kreditbetrag oberhalb der Vollmacht, fehlende Liquidität oder eine zu niedrige Kapitalquote führen weiterhin zur Vorlage und stündlichen erneuten Prüfung. Als Chefsache reservierte Vorgänge werden nicht automatisch entschieden. Diese Regeln gelten für Einzel- und Firmenkredite; die Kreditvorschau zeigt Risiko, erwarteten Verlust und Marge beim Wechsel der Sicherheiten.

Spielstände bis Schema 7 werden auf Schema 8 übernommen. Bestehende Führungsaufträge beginnen ohne Mindestmarge, ohne zusätzliche automatische Sicherheiten und mit Vorlage statt automatischer Ablehnung. Neue Führungsaufträge bieten die automatische Ablehnung und die bedarfsweise Sicherheitenprüfung an; das Entscheidungsrecht bleibt zunächst bei dir. Bestehende Kredite, Kassen, Mitarbeiter und persönliche Entwicklung bleiben erhalten.

## Rückversicherung hat Vorrang (v1.9.1)

Rückversicherungsaufträge stehen auf dem Schreibtisch an erster Stelle und werden vor allen anderen Aufgaben zugeteilt und freigegeben, auch vor Anlagenverkäufen. Fehlt Deckung oder endet sie innerhalb eines Spielmonats, wird der Auftrag bereits in der nächsten Spielstunde angelegt. Zu den 40 normalen Plätzen kommt ein reservierter Zusatzplatz für genau einen Rückversicherungsauftrag. Auch ein vollständig belegter Schreibtisch blockiert ihn dadurch nicht; bestehende Anfragen bleiben erhalten.

Ist kein geeigneter Mitarbeiter frei, unterbricht ein dem Führungsteam zugeordneter Mitarbeiter eine andere Aufgabe für die Rückversicherung. Restarbeit und Qualität bleiben beim Pausieren, Speichern und Fortsetzen erhalten. Freie geeignete Mitarbeiter werden bevorzugt, bevor laufende Arbeit pausiert wird. Fachliche Zuständigkeiten, Führungsaufträge und ausdrücklich als Chefsache reservierte Vorgänge bleiben berücksichtigt. Auch mit automatischer Priorität braucht der Abschluss einen passenden Mitarbeiter und die erforderlichen Entscheidungsrechte.

## Einzelverträge ohne Mengenlimit (v1.9.2)

Bank und Versicherung können mehr als 500 aktive Einzelverträge abschließen. Auch größere Bestände werden vollständig gespeichert, beim Laden geprüft und laufend abgerechnet. Bereits vorbereitete Anträge können ohne erneute Bearbeitung fortgesetzt werden, sobald die übrigen Entscheidungs-, Kapital- und Liquiditätsregeln erfüllt sind. Die Vertragsansicht zeigt weiterhin die ersten 60 Verträge und die Gesamtzahl des Bestands.

## Bilanz & Geldflüsse (v1.10)

**Bilanz öffnen** zeigt für Privatvermögen, Holding, Bank und Versicherung drei getrennte Bereiche: Geldflüsse, Gewinn und Verlust sowie Vermögen und Verbindlichkeiten. Du kannst zwischen dem laufenden Monat und dem letzten abgeschlossenen Monat wechseln. Die Privatbilanz ist auch unter **Dein Leben → Bilanz & Geldflüsse öffnen** erreichbar.

Die Geldflussrechnung führt von der Anfangskasse über sämtliche Ein- und Auszahlungen zum Endbestand. Ausschüttungen zeigen den konkreten Kapitalweg, den Nettobetrag beim Empfänger und die separat abgeführte Ausschüttungssteuer; beim Zahlenden steht zusätzlich der Bruttobetrag. Manuelle Überweisungen, regelmäßige Pläne und die Vorstandsautomatik werden erfasst. Ausschüttungen werden nicht noch einmal als Betriebsertrag besteuert.

Kapitalzufuhren, Anlagenkäufe und Verkäufe, Rück- und Endzahlungen, Kreditvergabe und Tilgung, Kundeneinlagen, eigene Darlehen, Gehälter, Gebühren, Steuern und ausgezahlte Schäden erscheinen in den Geldflüssen. Reservebildung, offene Gehälter und Zinsen sowie Marktwertänderungen erklären, weshalb Ergebnis, Kasse und Eigenkapital verschieden sind. Der Bilanzstand des letzten Monats bleibt mit den damals geltenden Marktwerten gespeichert.

Spielstände bis Schema 8 werden auf Schema 9 übernommen. Bestehende Kassen, Ergebnisse und Fortschritte bleiben erhalten. Frühere Geldflüsse lassen sich aus den alten Ergebnisdaten nicht rekonstruieren; die Ansicht kennzeichnet diese Lücke. Im laufenden Monat beginnt die Erfassung ab Übernahme, ab dem nächsten Monat ist der gesamte Zeitraum enthalten.

## Tempo

Standard: 5 echte Sekunden = 1 Spielstunde, 1 echte Stunde = 1 Spielmonat. 8 Stunden Abwesenheit ergeben 8 Spielmonate. Einstellbar auf 4×, 12× und 60×. Bei 60× entspricht eine echte Minute einem Spielmonat. Pause stoppt auch Offline-Fortschritt.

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

Keine automatische Rettung durch die Holding. Zahlungsunfähigkeit oder negatives Eigenkapital kann zur Abwicklung einer Tochter führen. Bedienhinweise und Modellbeschreibung stehen im Spiel in den Einstellungen.

## Lokal entwickeln

Node.js 20.11+ genügt, `npm install` ist nicht nötig.

```sh
npm start
npm test
npm run test:startup
```

Öffnen: http://localhost:4173/finance/

`npm run test:browser` prüft mit lokal installiertem Playwright den vollständigen Update-Ablauf gegen einen Testserver mit mehreren Releases: Startprüfung, manuelle Suche, Wiederverbinden, Installation ohne Internet, Erhalt von Spielstand und Speicherplätzen sowie Wiederherstellung nach fehlgeschlagenem Download. Alternativ wählen `PLAYWRIGHT_MODULE` und `CHROME_PATH` eine vorhandene Playwright-Installation und Browser-Binärdatei. Diese Werkzeuge sind nur für den Test erforderlich.

`npm run test:startup` prüft den Start bei 60× mit maximalem Offline-Fortschritt unter CPU-Drosselung, sichtbare Zwischenbilder, unveränderte gespeicherte Daten während der Berechnung und beim Verlassen der App, den pausierten Einstieg sowie den Export nach fehlgeschlagenem Modulladen. `npm test` vergleicht zusätzlich sämtliche Ergebnisse der abschnittsweisen und direkten Simulation einschließlich Jahreslimit, Zufallsentscheidungen, Spielpause und zurückgestellter Uhr. Der Update-Test prüft auch den Verlust des gesamten Offline-Caches bei erhaltenem Spielstand.

`npm run test:ui` prüft mobile Ansichten, Kennzahlen bereits vor dem Loslassen der Regler, beständige DOM-Knoten und Fokus, eine gehaltene Ziehgeste über mehrere Spielticks sowie Scrollen bei laufender Simulation. Der Interaktionstest drosselt die Browser-CPU auf ein Sechstel und erfasst lange blockierende Aufgaben. Zusätzlich spielt er Lebensplanung, Hauskauf, Einstellungen und Delegation, Produktgestaltung, Kreditprüfung und Bewilligung, Fremdfinanzierung und Rückzahlung sowie eine Krisenentscheidung durch und prüft diese Ansichten bei 320, 390 und 430 Pixeln Breite einschließlich Wiederherstellung nach Neuladen. Auf dem Schreibtisch prüft er kombinierte Filter, Suche, getrennte Filterauswahl je Unternehmen, Schadenseinschätzungen in der Vorschau, direkte Ablehnungen und Verlängerungen sowie laufende Filteraktualisierungen ohne Fokusverlust.

GitHub Pages wird über `.github/workflows/pages.yml` veröffentlicht. Vor jeder Veröffentlichung müssen die Modelltests, die mobilen Oberflächentests und die Start-, Datenrettungs- und Update-Tests in Chromium und WebKit erfolgreich sein. Der Build übernimmt nur die App-Dateien und Icons in das Pages-Artefakt. Pull Requests durchlaufen die Prüfungen ohne Veröffentlichung. Alle Asset-Pfade sind relativ und funktionieren im Projekt-Unterverzeichnis. `.nojekyll` verhindert Jekyll-Verarbeitung.

Service Worker cacht die vollständige App. Bei neuen Releases die Cache-Version in `sw.js` erhöhen. Die App prüft beim Start, beim Zurückkehren in den Vordergrund und nach Wiederherstellen der Verbindung automatisch auf Updates. Vordergrundprüfungen sind auf einmal pro Minute begrenzt; der dauerhaft sichtbare Knopf **Einstellungen → Nach Updates suchen** prüft jederzeit manuell. Ohne Verbindung wird keine Prüfung gestartet.

Eine gefundene Version wird vollständig vorgeladen; der Knopf wechselt zu **Update installieren**. Erst nach Antippen wird der aktuelle Spielstand gesichert und die App neu geladen. Manuelle Speicherplätze bleiben erhalten. Bei einem Speicherfehler wird die Installation gestoppt, damit der aktuelle Fortschritt vorher exportiert werden kann. Neue Versionen werden gemeinsam aktiviert, damit Oberfläche und Simulationsmodell zusammenpassen. Sowohl die Worker-Prüfung als auch das Laden neuer App-Dateien umgehen den HTTP-Cache.
