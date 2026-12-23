# Helt i bund (arbejdstitel)

Dansk selskabsspil: én spiller rangerer fem emner fra bedst til værst, og resten gætter rækkefølgen.

- **På én telefon:** telefonen går på skift.
- **På hver jeres mobil:** én mobil er vært, de andre scanner en QR-kode eller skriver en kode på fem bogstaver.

## Læg spillet på nettet

Spillet er rene filer uden byggetrin. Læg hele mappen på en statisk adresse med https, fx GitHub Pages.
Mobilerne sender data direkte til hinanden (WebRTC). PeerJS' gratis tjeneste hjælper dem med at finde hinanden,
så der skal være internet, og værtens skærm skal være tændt.

## Filer

| Fil | Indhold |
| --- | --- |
| `js/topics.js` | Emnerne. Ret og tilføj her. |
| `js/game.js` | Reglerne. Bruges af begge udgaver. |
| `js/net.js` | Forbindelsen mellem mobilerne. Kan skiftes ud med en database. |
| `js/app.js` | Skærmene. |
| `vendor/` | PeerJS 1.5.5 og qrcode-generator 2.0.4, begge MIT. |

Test reglerne med `npm test`.
