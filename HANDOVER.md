# Hapcent Studios: handover

The website and its admin panel are finished. Nothing else needs to be built.

## What the client or deployer needs to supply
1. **Contact details** in `js/config.js`: business email, WhatsApp number (digits only, international format), social links (blank ones stay hidden), EmailJS keys (contact forms will not send without them; setup is in README.md), optional Google Analytics ID.
2. **Content**: sign in at `/admin` and add projects and articles. Project images go in `assets/work/`.
3. **Hosting**: ordinary cPanel / Apache hosting with PHP 7.4 or newer. Upload the whole folder (including the hidden `.htaccess`) to `public_html`. No database and no Node needed. The admin saves content in a `data/` folder that the site creates itself; the hosting must allow writing there. Back it up with the site. Check that `/admin` opens the login page.
4. **Admin login**: username `Hapcentstudios`, password `Hapcentstudios`. Change the password under "Change password" in the admin before the site goes live (12+ characters, mixed). Activate the SSL certificate in cPanel, then un-comment the three HTTPS-redirect lines at the top of `.htaccess`. Do not delete the `hapcent-data` (or `data/`) folder or `assets/uploads/` when updating files.
5. **Sitemap**: add `sitemap.xml` once the domain is known.


## If sign-in says "Cannot connect"
The admin only works when the page is opened from the website's address (for example `https://yourdomain.com/admin`), never by double-clicking `admin.html`. Check that all files, including the hidden `.htaccess`, are uploaded to `public_html`, and that the host runs PHP 7.4 or newer.
