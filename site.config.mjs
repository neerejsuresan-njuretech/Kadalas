// Everything you are likely to change lives here. Run `npm run build` after editing.
export default {
  name: 'Kadalas',
  malayalam: 'കടലാസ്',
  company: 'Njure Tech',
  group: 'Njure Group',
  groupUrl: 'https://njuregroup.in',
  companyUrl: 'https://tech.njuregroup.in',
  url: 'https://kadalas.njuregroup.in',
  email: 'info@njuregroup.in',
  place: 'Kozhikode, Kerala, India',
  updated: '29 December 2026',

  // Google AdSense. The client puts Google's script on every page but the 404 page.
  // An ad space shows Njure Group's own products until its slot below has an ad unit id.
  adsense: {
    client: 'ca-pub-4218246922780517',
    slots: { all: '', result: '', page: '', home: '', more: '' }, // ad unit numbers from AdSense. `all` is used wherever the others are empty.
    // Keep Auto ads off in AdSense: they can cover the page.
  },

  // Ad-free files. Every tool is free with ads. Free files also carry the Kadalas mark, and PDFs one extra page
  // (public/assets/promo.pdf, made from design/promo.html). An ad-free file has none of these.
  // Buyers pay on a Razorpay payment page. If you change the price there, change it here too:
  // files given = amount paid / price.
  adFree: { price: 1, packs: [1, 5, 10, 25, 50, 100], start: 10, max: 500, page: 'https://pages.razorpay.com/kadalas' },

  // The most a visitor can put through a tool in one go. It protects their
  // device from running out of memory, and costs you nothing.
  limits: { files: 100, mb: 500 },

  // Shown in ad spaces until AdSense is switched on.
  house: [
    { name: 'Ludo with friends', text: 'Play online together, each on your own phone.', url: 'https://ludo.njuregroup.in', action: 'Play Ludo' },
    { name: 'Funzone', text: 'Browser games for one player or many.', url: 'https://funzone.njuregroup.in', action: 'Open Funzone' },
    { name: 'SCRIBBLE-IT', text: 'IT service desk software from Njure Tech.', url: 'https://scribbleit.njuregroup.in', action: 'See SCRIBBLE-IT' },
  ],
};
