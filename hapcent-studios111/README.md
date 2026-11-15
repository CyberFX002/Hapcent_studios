# Hapcent Studios

Website for Hapcent Studios, a creative and technology agency covering digital marketing, creative services and web development.

Static multi-page site. Plain HTML, CSS and JavaScript, no framework and no runtime dependencies. Pages are generated from small reusable templates by a one-file Python script, so the output stays fast and easy to host anywhere.

Central message: *We combine strategy, creativity and technology to grow businesses.*

## Pages

| Page | File |
| --- | --- |
| Home | `index.html` |
| About | `about.html` |
| Services | `services.html` |
| Work (portfolio, filterable) | `work.html` |
| Process (with FAQ) | `process.html` |
| Insights (articles) | `insights.html`, `article.html` |
| Contact (multi-step project enquiry + quick message) | `contact.html` |

## Project structure

```
_src/               templates: layout, header, footer and one file per page
build.py            generates the .html pages from _src (python3 build.py)
css/style.css       all styles and design tokens
js/main.js          interactions, filters, forms
js/config.js        your contact details and form settings   <- edit this first
js/projects.js      portfolio data (empty until you add work)
js/insights.js      article data (empty until you add articles)
assets/             logos, favicons, social share image
vercel.json         clean URLs + security headers (Vercel)
_headers            security headers (Netlify)
```

## First-time setup

Open `js/config.js` and fill in:

- `email`: where visitors can reach you (also used as a fallback if EmailJS isn't set up)
- `whatsapp`: international format, digits only, e.g. `2348012345678`
- `social`: any profile links you want shown (blank ones are hidden automatically)
- `emailjs`: the three values from your EmailJS account (below)
- `ga4Id`: optional, e.g. `G-XXXXXXXXXX`, switches on Google Analytics

Anything left blank is hidden rather than shown broken. WhatsApp buttons and the floating WhatsApp button only appear once a number is set.

## Connecting the forms (EmailJS)

Both forms (project enquiry and quick message) send through the same EmailJS template, so you only need one.

1. Create a free account at emailjs.com and connect an email service. Copy the **Service ID**.
2. Create a template. Use `{{subject}}` as the subject and `{{summary}}` as the body. Set **Reply-To** to `{{email}}`. Copy the **Template ID**.
3. Copy your **Public Key** from Account → General.
4. Paste the three values into `emailjs` in `js/config.js`.

Other variables you can use in the template: `form_type`, `name`, `email`, `phone`, `company`, `country`, `services`, `budget`, `timeline`, `reference`, `message`, `requirements`.

If EmailJS isn't configured but `email` is, the form falls back to opening the visitor's email app. If neither is set, the form shows a clear "not connected yet" message instead of silently dropping the enquiry.

## Adding a portfolio project

Open `js/projects.js` and add an object to the array:

```js
{
  title: "Project name",
  category: "web",            // marketing | brand | motion | photo | web
  tags: ["Website", "Brand"],
  year: "2026",
  summary: "One or two sentences on the brief and the result.",
  image: "assets/work/project-name.jpg",   // 4:3 works best
  url: ""                                  // optional case study or live link
}
```

Save and refresh. The grid and category filters build themselves, and the "coming soon" panel disappears. Put images in `assets/work/`.

## Adding an article

Open `js/insights.js` and add an object:

```js
{
  slug: "why-your-website-and-ads-should-match",
  title: "Why your website and your ads should match",
  category: "Marketing",       // Marketing | Brand & Design | Web & Technology | Business Growth
  date: "2026-12-01",
  readTime: "4 min read",
  excerpt: "Short summary shown on the Insights page.",
  content: "<p>Article body as HTML.</p>"
}
```

It appears on the Insights page and opens at `article.html?slug=your-slug`. Articles are rendered in the browser, which is fine for a young blog. If search traffic to articles becomes important, move them to their own static pages.

## Editing page content

Edit the files in `_src/pages/` (or the header and footer in `_src/partials/`), then run:

```
python3 build.py
```

This regenerates the `.html` files in the project root. Services, process steps, FAQ and form options live as data at the top of `build.py`, so changing them in one place updates every page that uses them.

To enable canonical URLs, the share image tag and a `sitemap.xml`, set `SITE_URL` at the top of `build.py` (for example `https://www.yourdomain.com`) and rebuild.

## Running locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly also works.

## Deploying

Upload the project to any static host.

- **Vercel:** works as-is. `vercel.json` turns on clean URLs (`/about` instead of `/about.html`) and security headers.
- **Netlify:** works as-is. `_headers` adds the security headers. Turn on "Pretty URLs" in the site's asset optimisation settings for clean URLs.
- **GitHub Pages / shared hosting:** works as-is, with `.html` URLs.

`_src/`, `build.py` and the docs don't need to be served, but are harmless if they are.

## Photography

All photos are free-to-use images from Unsplash (Unsplash licence, no attribution required), hot-linked from their CDN at the right size for each slot, lazy-loaded and cropped with the face kept in frame. They are placeholders for a studio that doesn't have its own photography yet, so the captions are generic and no photo is presented as your team or your clients.

To use your own photos, drop them in `assets/photos/` and change the entry in the `IMAGES` table at the top of `build.py`:

```python
"team-laptops": ("assets/photos/our-team.jpg", "Hapcent Studios team at work"),
```

Then run `python3 build.py`. Local photos load faster and don't depend on a third party, so replace the hot-linked ones before launch where you can.

**Hero images.** The home hero is a four-photo slideshow (`.hero-slides` at the top of `_src/pages/index.html`) and every inner page has one background photo in its `.hero-bg` line. Each is a `{{img:key|1800x1000|bg}}` token, so to change one, change the key to any entry in `IMAGES`. A dark overlay in `css/style.css` (`.hero-bg::after`) keeps the text readable over any photo. The slideshow pauses when the tab is hidden and doesn't auto-advance for visitors who prefer reduced motion.

Photographers credited: Christina @ wocintechchat.com M (#WOCinTech Chat collection), Olorunyomi Solomon, Samson Balogun, Cytonn Photography, Isaiah McClean, Tamarcus Brown and the Disrupt team, all via unsplash.com.

## Brand

- Green `#11973A`, black `#000000`, white `#FFFFFF`
- Font: Rubik
- Logo files in `assets/`: `logo-wordmark.png` and `logo-mark.png` for light backgrounds, `-light` versions (white lettering) for dark backgrounds. They are cut from the supplied artwork and are not redrawn.

## Notes

- No portfolio items, testimonials, statistics or awards are included. Every one of those areas is built to take real content when it exists.
- Accessibility: skip link, keyboard-operable menu, tabs and accordion, labelled form fields with inline errors, visible focus states, and reduced-motion support.

## Author

Built by Kanu Favour (CyberFX).
