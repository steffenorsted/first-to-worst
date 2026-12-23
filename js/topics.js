// Emnerne. Hver pakke har et id, et navn og en liste. Tilføj frit; undgå dubletter på tværs.
const PACKS = [
  { id: 'hverdag', name: 'Hverdag', topics: [
    'At vågne fem minutter før vækkeuret', 'Rent sengetøj', 'At tømme opvaskemaskinen', 'Mandag morgen', 'At finde en halvtredser i en gammel jakke',
    'Våde sokker', 'At folde vasketøj', 'En aflyst aftale', 'At ligge i ske', 'Naboens boremaskine', 'Lugten af nyslået græs', 'At støvsuge under sofaen',
    'Et langt varmt bad', 'At være først på arbejde', 'Smalltalk i elevatoren', 'At snooze tre gange', 'En fyldt brændeovn', 'At gå tidligt i seng en fredag',
    'Kø ved kassen', 'At krydse noget af på en liste', 'At miste den ene handske', 'Regn på taget', 'At skifte dynebetræk', 'En uventet pakke', 'At glemme et navn'] },
  { id: 'mad', name: 'Mad og drikke', topics: [
    'Leverpostej', 'Kold pizza til morgenmad', 'Rosenkål', 'Den første kop kaffe', 'Koriander', 'Lakridsis', 'Rugbrød med æg og rejer', 'Alkoholfri øl', 'Karrysild',
    'Pommes frites fra en andens tallerken', 'Hjemmebagte boller', 'Oliven', 'Blåskimmelost', 'Buffet', 'Suppe som aftensmad', 'En rå gulerod', 'Tykmælk med drys', 'Rosiner i boller',
    'Remoulade', 'Stærk chilisovs', 'At spise alene på restaurant', 'Rødbeder', 'Flødeboller', 'Rabarber', 'Havregrød'] },
  { id: 'dansk', name: 'Typisk dansk', topics: [
    'Fællessang', 'Campingvogn i Vestjylland', 'Janteloven', 'Kolonihave', 'At cykle i modvind', 'Kagemand', 'Loppemarked', 'Sankt Hans-bål',
    'Hjemmelavede festsange', 'Tre timers forsamlingshus', 'Håndbold i fjernsynet', 'Vinterbadning', 'Store bededag', 'Sommerhus i regnvejr', 'Dannebrog på fødselsdagsbordet',
    'Pølsevogn klokken to om natten', 'At tage nummer hos bageren', 'Kongespil', 'Rundstykker', 'Generalforsamling i boligforeningen', 'En hyggekrog', 'Roskilde Festival',
    'Molbohistorier', 'Storebæltsbroen', 'Kartoffelferie'] },
  { id: 'fritid', name: 'Ferie og fritid', topics: [
    'All inclusive', 'At sove i telt', 'Vinduesplads i flyet', 'Karaoke', 'At løbe en tur før morgenmad', 'Brætspil med lange regler', 'Museer', 'Forlystelser, der vender på hovedet',
    'Charterguidens velkomstmøde', 'At læse en hel bog på en dag', 'Skiferie', 'Yoga', 'En koncert i regnvejr', 'At fiske', 'Strikning', 'Storbyferie med rullekuffert', 'Escape room',
    'Fitnesscenter i januar', 'Sand i alting', 'At se solopgangen', 'Puslespil med 2.000 brikker', 'Roadtrip', 'Standup', 'Saunagus', 'Svampejagt'] },
  { id: 'digital', name: 'Skærm og teknik', topics: [
    'Gruppechats', 'Talebeskeder', 'Selfies', 'Podcasts i dobbelt tempo', 'At få læst en besked uden svar', 'Cookiebokse', 'En telefon på en procent', 'Videomøder med kamera', 'Robotstøvsugere',
    'At se en hel serie på en weekend', 'Undertekster', 'Adgangskoder med specialtegn', 'Støjreducerende hovedtelefoner', 'Spoilere', 'Selvbetjeningskasser', 'At slette sociale medier',
    'E-bøger', 'Elløbehjul', 'Autocorrect', 'Digital Post', 'Gamle feriebilleder', 'Telefonsælgere', 'GPS, der beregner en ny rute', 'Mørk tilstand', 'Opdateringer lige nu'] },
  { id: 'jul', name: 'Jul', topics: [
    'Risalamande', 'At danse om juletræet', 'Pakkeleg', 'Julefrokost med kollegerne', 'Brunkager', 'Julemusik i november', 'Kalendergaver', 'At skrælle kartofler den 24.', 'Gløgg', 'Mandelgaven',
    'Et ægte juletræ', 'Nisser i vindueskarmen', 'At bytte gaver', 'Julekalender i fjernsynet', 'Flettede julehjerter', 'Brunede kartofler', 'Snaps til silden', 'Hjemmelavede gaver', 'Juleaften hos svigerfamilien',
    'Rester den 27. december', 'Adventskrans', 'Julesweater', 'Luciaoptog', 'Hvid jul', 'Gavekort'] },
];
if (typeof module !== 'undefined') module.exports = { PACKS };
