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
| Content admin (login required) | `admin.html` |
| Contact (multi-step project enquiry + quick message) | `contact.html` |

## Project structure

```
_src/               templates: layout, header, footer and one file per page
api/index.php       PHP backend for the admin: login and content (saved in data/)
build.py            generates the .html pages from _src (python3 build.py)
css/style.css       all styles and design tokens
js/main.js          interactions, filters, forms
js/config.js        your contact details and form settings   <- edit this first
js/projects.js      portfolio data (empty until you add work)
js/insights.js      article data (empty until you add articles)
assets/             logos, favicons, social share image
.htaccess           routes /api to PHP, clean URLs, hides internal files (Apache/cPanel)
data/               created automatically: your projects, articles and admin password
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

## Managing projects and articles

Open `/admin` and sign in with username `Hapcentstudios` and password `Hapcentstudios`. You can change the password any time under "Change password" in the admin (12+ characters, mixed). From there you can create, edit, publish, unpublish or delete projects and articles. New items are published by default; untick "Publish" to keep a draft.

Projects and articles both have an image. Use **Upload image** in the admin to pick a photo from your computer; it is shrunk in the browser (max 1600 px) and saved in `assets/uploads/` on the server, so the folder must be writable (normal on cPanel). You can also paste an image link instead. Removing or replacing an image, or deleting its project or article, deletes the uploaded file. The project link is optional. Article content is plain text; separate paragraphs with a blank line.

The admin runs on ordinary PHP hosting (Apache with PHP 7.4 or newer, as on cPanel). No database and no Node are needed. Content and the admin account are saved in a `hapcent-data` folder next to `public_html` (outside the website, so it can't be reached from the internet). If the host doesn't allow that, the site falls back to a protected `data/` folder inside the site. Back this folder up like the rest of the site and don't delete it when updating files. Optional server settings: `ADMIN_USERNAME` (defaults to `hapcentstudios`) and `ADMIN_PASSWORD` (the first-run password).

## Editing page content

Edit the files in `_src/pages/` (or the header and footer in `_src/partials/`), then run:

```
python3 build.py
```

This regenerates the `.html` files in the project root. Services, process steps, FAQ and form options live as data at the top of `build.py`, so changing them in one place updates every page that uses them.

To enable canonical URLs, the share image tag and a `sitemap.xml`, set `SITE_URL` at the top of `build.py` (for example `https://www.yourdomain.com`) and rebuild.

## Running locally

With PHP installed, from the project folder:

```
php -S localhost:8000
```

Then open http://localhost:8000/admin.html. The admin needs PHP (it will not work with a plain static server).

## Deploying (cPanel / shared hosting)

1. Fill in `js/config.js` (see above).
2. Upload everything in the project folder to `public_html` (or the domain's folder). Make sure `.htaccess` is uploaded too; some file managers hide dotfiles.
3. Check that `/admin` opens the login page. If the host is Apache with PHP 7.4+, nothing else is needed.
4. Sign in, change the password, and add your content.

`_src/`, `build.py` and the docs are blocked from download by `.htaccess`. If the host uses Nginx instead of Apache, route `/api/` to `api/index.php` and deny `/data/` in its config.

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

## Security notes

- Passwords are stored hashed. Changing the password signs out every other session and needs the current password. The starting password is public knowledge to anyone who has read these notes, so change it before the site goes live.
- Repeated failed sign-ins lock the visitor out for 15 minutes (and slow down attacks from many addresses).
- Sessions last 8 hours, are HttpOnly and SameSite=Strict, and writes are accepted only from this site.
- Uploaded images are re-encoded on the server (hidden data and location info are removed), renamed randomly, and stored in `assets/uploads/`, where scripts cannot run. Unused uploads are cleaned up automatically.
- `.htaccess` adds security headers, and a strict content-security policy on the admin page. After the SSL certificate is active, remove the `#` from the three HTTPS-redirect lines at the top of `.htaccess`.
