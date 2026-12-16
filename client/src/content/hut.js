// Static texts of the home page (one hut only, confirmed by the PO; a change is a change request to the team, #28).
// The hut and the places around it are invented for the project. Data only, no markup.
// H1 (home page for the final video): photos from Pixabay (Pixabay Content License: free to use and modify, no
// attribution required, so no credits on the page). Sources, for the record: pixabay.com/photos/ ids 6933693 (hero),
// 2471095 (Book a table, the sign of the real hut cropped out), 8924791, 2534484, 4975994, 4528489, 5228124.
import bookPhoto from '../assets/home/card-book.webp';
import heroPhoto from '../assets/home/hero-rifugio.webp';
import alpePhoto from '../assets/home/poi-alpe-fontana.webp';
import lakePhoto from '../assets/home/poi-lago-bianco.webp';
import marmotPhoto from '../assets/home/poi-belvedere-marmotte.webp';
import mealsPhoto from '../assets/home/meals-polenta.webp';
import summitPhoto from '../assets/home/poi-punta-aquila.webp';

// Photo sizes in pixels (width and height on <img>, so the page does not jump while they load).
const CARD = { width: 800, height: 450 };

export const hut = {
  name: 'Mountain Hut', // also the h1 the E2E smoke test looks for
  // H1: the key facts bar under the hero; the same facts as in the texts below.
  facts: [
    { label: 'Altitude', value: '2,180 m' },
    { label: 'Open', value: 'All year' },
    { label: 'From Pian Grande', value: '2 h 15 min, easy trail' },
    { label: 'Phone', value: '+39 0175 123 456' },
  ],
  tagline:
    'A stone hut at 2,180 m in the upper Val Serena, open all year: ' +
    'hot meals, a warm room and a view over the glacier.',
  description:
    "The hut stands on the grassy shoulder of Colle dell'Aquila, where the trail from the valley meets the high " +
    'routes. It has a dining room with shared tables, dormitories and a winter room that is always open. ' +
    'The warden and the team cook with local products: polenta, mountain cheeses and soups, with vegetarian ' +
    'dishes every day. Meals are served in turns at lunch and dinner, so booking a table ahead is the best way ' +
    'to be sure of a seat.',
  location:
    "Colle dell'Aquila, 2,180 m, at the head of Val Serena in the western Alps. The hut faces south, above " +
    "Lago Bianco, with the Punta dell'Aquila (2,790 m) behind it. There is no road: the hut can only be " +
    'reached on foot.',
  gettingThere:
    'Drive to the car park of Pian Grande (1,520 m), at the end of the Val Serena road (on summer weekends also ' +
    'by bus from Borgo Serena). From there follow trail no. 12: 2 h 15 min, 660 m of ascent, easy trail (CAI grade E). ' +
    'In winter the same trail is marked for snowshoes: check the avalanche bulletin before leaving and, if in ' +
    'doubt, call the hut on +39 0175 123 456.',
  // Each item: { name, description, walkingTimeMin, photo? } (minutes on foot from the hut; photo: H1)
  pointsOfInterest: [
    {
      name: 'Belvedere delle Marmotte',
      description: 'A short walk to a viewpoint where marmots are easy to see',
      walkingTimeMin: 15,
      photo: { src: marmotPhoto, alt: 'A marmot standing in a meadow with flowers', ...CARD },
    },
    {
      name: 'Lago Bianco',
      description: 'A glacial lake below the hut, good for a picnic',
      walkingTimeMin: 25,
      photo: { src: lakePhoto, alt: 'A blue mountain lake below green slopes', ...CARD },
    },
    {
      name: 'Alpe Fontana',
      description: "Old stone shepherds' huts, still used in summer",
      walkingTimeMin: 40,
      photo: { src: alpePhoto, alt: 'A stone hut with sheep grazing on a mountain pasture', ...CARD },
    },
    {
      name: "Punta dell'Aquila",
      description: 'The summit above the hut, with a view of the whole valley; a path for expert hikers (CAI grade EE), the last part on rocks',
      walkingTimeMin: 105,
      photo: { src: summitPhoto, alt: 'A stone summit cross in front of snowy peaks and clouds', ...CARD },
    },
  ],
  // H1: the other photos of the page. The hero photo is a background (alt ''): the title and tagline say it all.
  photos: {
    hero: { src: heroPhoto, alt: '', width: 1600, height: 550 },
    book: { src: bookPhoto, alt: '', ...CARD }, // "Book a table" card: decorative, the card text says it all
    meals: { src: mealsPhoto, alt: 'Braised beef with polenta and green beans', ...CARD },
  },
  // H1: the footer of every page, shown as plain text (no links). Invented, like the hut: the .example domain is
  // reserved (RFC 2606), so the website and the email cannot belong to anyone. A social account name cannot be
  // reserved: "mountain_hut_example" is only a name that says it is an example.
  contacts: {
    website: 'www.mountainhut.example',
    area: 'Val Serena – Western Alps',
    address: "Colle dell'Aquila, 2,180 m, upper Val Serena",
    phone: '+39 0175 123 456',
    email: 'info@mountainhut.example',
    socials: [
      { label: 'Instagram', value: '@mountain_hut_example' },
      { label: 'Facebook', value: '@mountain_hut_example' },
      { label: 'X', value: '@mountain_hut_example' },
    ],
  },
};
