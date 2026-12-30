# Kadalas

PDF and photo tools that run in the visitor's browser. By Njure Tech.
Live address: https://kadalas.njuregroup.in

## Change something

- **Price per file, limits, email, AdSense ID, the products shown in ad spaces:** `site.config.mjs`
- **Words on each tool page:** `src/tools.mjs`
- **Home, ad-free page, privacy, terms, refunds, contact:** `src/pages.mjs`
- **What the tools do:** `public/assets/js/`

## Run and publish

```
npm install
npm run build      # makes dist/
npx wrangler dev   # try it on this computer
npx wrangler deploy
node test/worker.mjs   # checks the payment code
```

With Cloudflare's Git connection, set the deploy command to `npx wrangler deploy`. It builds by itself.

## Cost

Pages and tools are static files, which Cloudflare serves free and without a request limit.
Only `/api/*` (buying and counting ad-free files) runs a Worker, within the free 100,000 requests a day
shared by all Workers on the account. The count is kept in a small Cloudflare D1 database
named `kadalas`, also on the free plan.

## Ad-free files

Every tool is free with ads. A visitor can buy files at ₹1 each, and sees no ads while any are left.
A file is counted when a result is saved, shared or copied. Joining or cutting counts as one, and sending
the same file through more tools is not counted again.

Buyers pay on a Razorpay **payment page** (its address is `adFree.page` in `site.config.mjs`). Razorpay then calls
`https://kadalas.njuregroup.in/api/razorpay`, and the files appear in the buyer's browser. No Razorpay API keys are used.

- The payment page needs a price field named **Files** at ₹1 with quantity, and a text field named **Kadalas code**.
  Kadalas fills both in through the link. Do not rename them.
- To refund unused files, refund ₹1 for each one in Razorpay. The count is corrected by itself.

## Free files

Free results carry a small "Made with Kadalas" mark, and PDFs get one last page about Njure Group. Ad-free files have neither. Photos from Form photo and Passport photo sheet never get a visible mark, and nor do pictures under 400 pixels: a mark there could get an application rejected. `public/assets/js/brand.js` does this.

To change the last page, edit `design/promo.html`, then run `python3 design/faces.py` and `node design/promo.mjs` on a computer with Chrome. It writes `public/assets/promo.pdf`; keep it small, because it is added to every free PDF. The number of tools is written in that page by hand. To change the mark, edit and run `design/mark.py`.

## Edit PDF

`public/assets/js/ops-edit.js` rewrites the words inside the page and leaves the font alone. Letters come from the font stored in the PDF. Letters it does not hold are named on screen before saving. New Malayalam, Hindi, Tamil or Arabic words cannot be typed yet.

## Payment notifications

In Razorpay: Account & Settings, Webhooks. URL `https://kadalas.njuregroup.in/api/razorpay`, events
`payment.captured` and `refund.processed`, and a secret of your choice.

In Cloudflare: Workers & Pages, kadalas, Settings, Variables and Secrets. Type **Secret**:

| Name | Value |
| --- | --- |
| `RAZORPAY_WEBHOOK_SECRET` | exactly the same secret as in Razorpay |
| `PASS_SECRET` | already set. Do not change it: buyers would have to enter their payment ID again |

The ad-free page says "not on sale yet" until both exist. Never put them in this repository.

## Turn on AdSense

1. In AdSense, add the site `njuregroup.in`. Approval is for the main domain and covers this address.
2. Put the publisher ID in `site.config.mjs` as `adsense.client`, then deploy.
3. `https://njuregroup.in/ads.txt` must contain the line AdSense gives you. The one on this site alone is not enough.
4. After approval, make a display ad unit and put its number in `adsense.slots.all`. Each kind of space can also have its own.
   Keep Auto ads off: they can cover the page.
5. For visitors in the EEA, UK and Switzerland, switch on Google's consent message in AdSense, Privacy & messaging.

## Libraries

@cantoo/pdf-lib (MIT), PDF.js (Apache 2.0), Tesseract.js and its language data (Apache 2.0), JSZip (MIT),
heic2any (MIT, contains libheif, LGPL), Anek by Ek Type (OFL).
