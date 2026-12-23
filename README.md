# Melde

![Melde](titelbild.png)

Melde ist ein Kartenspiel mit Spielkarten für 3 oder 4 Spieler. Du spielst im Browser (auch am Handy) allein gegen den Computer oder online mit Freunden. Es braucht keinen eigenen Server und kein Konto.

## Mehrspieler

- Einer eröffnet einen Raum (3 oder 4 Spieler) und schickt den Code oder Link an die anderen.
- Die Spieler verbinden sich direkt miteinander (WebRTC über PeerJS). Der Gastgeber führt das Spiel, jeder sieht nur seine eigenen Karten.
- Freie Plätze übernimmt der Computer. Wer den Raum verlässt, wird durch den Computer ersetzt.
- Im Raum gibt es einen Chat.
- Braucht Internet und ein geladenes PeerJS (jsDelivr). In sehr strengen Netzen (Firmen-WLAN, manche Mobilfunknetze) kann die Verbindung scheitern, weil kein TURN-Server eingerichtet ist.

## Spielen

Öffne `index.html` im Browser, oder aktiviere GitHub Pages (siehe unten).

## Regeln

**Karten**

- 32 Spielkarten
- 3 Spieler: je 10 Karten (3-3-4), 2 Drückerkarten. Der Ansager spielt allein, die anderen zwei sind ein Team.
- 4 Spieler: je 8 Karten (3-3-2), keine Drückerkarten, zwei feste Teams. Die Partner sitzen sich gegenüber.

**Trumpf** (von hoch nach niedrig)

1. Kreuz-Dame (immer die höchste)
2. Spitze (die 7 der Trumpffarbe)
3. Pik-, Herz-, Karo-Dame
4. Kreuz-, Pik-, Herz-, Karo-Bube
5. Ass, 10, König, 9, 8 der Trumpffarbe

Die übrigen Farben gehen Ass, 10, König, 9, 8, 7.

**Augen:** Ass 11, 10 = 10, König 4, Dame 3, Bube 2, insgesamt 120. Zum Gewinnen braucht man 61.

**Reizen**

- Angesagt wird die Zahl der Trümpfe: die meisten Karten einer Farbe (mit der 7, ohne Damen und Buben) plus alle Damen und Buben.
- Die niedrigste Ansage ist 5. Man geht immer höher.
- Man darf bis zur Kartenzahl reizen (3 Spieler: bis 10, 4 Spieler: bis 8), auch mit weniger Trümpfen, das ist das eigene Risiko. Hat man am Ende (bei 3 Spielern nach dem Aufnehmen der Drückerkarten) weniger Trümpfe als angesagt, ist das Spiel verloren.
- Es wird reihum gereizt: Wer eine Zahl sagt, wird vom anderen mit „Ja“ gehalten oder ist weg. Bei Gleichstand hat Kreuz Vorrang, sonst der Vorhand.
- Der Gewinner sagt die Trumpffarbe an, bevor er die Drückerkarten aufnimmt.
- Haben alle gepasst, wird eingepasst und neu gegeben.

**Drückerkarten (3 Spieler):** Der Ansager nimmt die 2 Karten auf und legt 2 ab. Nicht erlaubt sind zwei 10er, zwei Asse oder 10 plus Ass.

**Zu viele Trümpfe**

- Man darf nicht alle Karten als Trumpf haben (10 bei 3 Spielern, 8 bei 4 Spielern). Wer mit Partner spielt, gibt dann einen Trumpf an ihn ab und bekommt verdeckt eine Karte zurück (kein Trumpf).
- Wer allein spielt, muss nach dem Aufnehmen der Drückerkarten so ablegen, dass höchstens 9 Trümpfe bleiben. Hat er inklusive Drückerkarten 12 Trümpfe, spielt er mit 10.
- Wer mit Partner spielt und nur einen Trumpf hat, darf ihn dem Partner geben. Der Trumpf wird den Gegnern gezeigt, der Partner gibt verdeckt eine Karte zurück.
- Das wird nach dem Reizen und der Trumpfansage geprüft.

**Spiel:** Die Vorhand spielt aus. Man muss bedienen, sonst mit Trumpf stechen, sonst darf man frei abwerfen.

**Punkte**

- Karo, Herz, Pik: 2 Punkte, Kreuz: 4 Punkte.
- Über 90 Augen: +2 Punkte. Alle Stiche gemacht: 6 Punkte (statt Grundwert). Mit Kreuz gibt es dafür keine Punkte, stattdessen bekommt jeder Gegner einen Kopf.
- Verloren: Die Gegner bekommen das Doppelte, bei unter 30 Augen noch einmal das Doppelte.
- Wer 12 Punkte erreicht, gewinnt die Partie. Der Verlierer bekommt Köpfe: 4 bei 0 Punkten, 2 bei 1 bis 6, 1 bei 7 oder mehr. Erreichen zwei Spieler gleichzeitig 12, bekommt der Verlierer die Köpfe von beiden (doppelt). Danach beginnt alles bei 0.

**Kontra, Re, Klopfen, Bock**

- Kontra (nur die Gegner) verdoppelt, Re (nur der Ansager) verdoppelt noch einmal. Klopfen, Kontra, Re und Gegenklopfen sind Knöpfe oben links am Tisch und gelten bis zur ersten ausgespielten Karte.
- Klopfen: Der Ansager muss alle Stiche machen. Gelingt das, bekommen die Gegner 4 Köpfe, sonst er 8. Sobald ein Gegner einen Stich macht, ist das Spiel sofort zu Ende und der Klopfer hat verloren. Gegenklopfen verdoppelt die Köpfe. Es zählen nur Köpfe.
- Nach Kontra und Re folgen 3 (bei 3 Spielern) oder 4 (bei 4 Spielern) Bockspiele, in denen alles doppelt zählt.

## Entwicklung

Die Quellen liegen in `src/`:

- `engine.js`: Spielregeln, Reizen, Wertung und Computer-Spieler (ohne Oberfläche)
- `game.js`: Spielablauf auf der Seite des Gastgebers (eigene Sicht pro Spieler)
- `net.js`: Räume, Lobby, Chat und Verbindung (PeerJS)
- `ui.js`: Oberfläche, Ton, Chat
- `template.html`: Seite und Gestaltung

```
npm test       # Regeltests, simulierte Spiele und Mehrspieler-Tests
npm run build  # baut index.html neu
```

Zum Entwickeln braucht man nur Node.js (ab Version 18).

## GitHub Pages

1. Repository auf GitHub anlegen und den Inhalt hochladen.
2. Unter *Settings → Pages* als Quelle *GitHub Actions* wählen.
3. Der Workflow in `.github/workflows/pages.yml` testet, baut und veröffentlicht die Seite bei jedem Push auf `main`.
