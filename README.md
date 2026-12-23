# First to Wörst

Dansk selskabsspil: én spiller rangerer fem emner fra bedst til værst, og de andre gætter rækkefølgen.
Hold spiller mod hinanden (en holdkammerat gætter), eller alle spiller sammen mod spillet.

- **På én telefon:** telefonen går på skift.
- **På hver jeres mobil:** én mobil er vært, de andre scanner en QR-kode eller skriver en kode på fem bogstaver.

## Læg spillet på nettet

Spillet er rene filer uden byggetrin. Læg hele mappen på en statisk adresse med https, fx GitHub Pages.
Mobilerne prøver først at tale direkte sammen (WebRTC). PeerJS' gratis tjeneste hjælper dem med at finde hinanden.
Kan de ikke det, går beskederne gennem en gratis, offentlig MQTT-tjeneste (EMQX eller HiveMQ), krypteret med en nøgle
lavet af rumkoden. Koden er kort, så brug ikke spillet til hemmeligheder. Tjenesterne lover ikke oppetid.
Der skal være internet, og spillet skal være åbent på værtens skærm.

## Filer

| Fil | Indhold |
| --- | --- |
| `js/topics.js` | Emnerne. Ret og tilføj her. |
| `js/game.js` | Reglerne. Bruges af begge udgaver. |
| `js/net.js` | Forbindelsen mellem mobilerne. Kan skiftes ud med en database. |
| `js/app.js` | Skærmene. |
| `js/snow.js` | Sneen i baggrunden. Slet linjen i `index.html` for at fjerne den. |
| `vendor/` | PeerJS 1.5.5, MQTT.js 5.18.1 og qrcode-generator 2.0.4, alle MIT. |

Test reglerne med `npm test`.
