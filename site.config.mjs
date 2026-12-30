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
    // The AdSense unit for each kind of space. When Google has no ad, the space shows our own products.
    slots: { result: '9256288193', page: '9256288193', home: '9256288193', feed: '2379676629', article: '4705834941', more: '6658667133' },
    // What the native units need besides their number.
    kinds: { feed: { 'data-ad-format': 'fluid', 'data-ad-layout-key': '-7r+f0-1i-42+d5' }, article: { 'data-ad-format': 'fluid', 'data-ad-layout': 'in-article' }, more: { 'data-ad-format': 'autorelaxed', 'data-matched-content-ui-type': 'image_sidebyside,image_stacked', 'data-matched-content-rows-num': '3,1', 'data-matched-content-columns-num': '1,4' } },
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
