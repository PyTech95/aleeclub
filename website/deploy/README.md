# Alee Club website deploy (VPS)

The site is plain static files (no build step). Folder: `website/`.

1. Copy the files to the server (only these, nothing else is touched):
   ```bash
   mkdir -p /var/www/aleeclub-site
   rsync -a --delete --exclude deploy /path/to/repo/website/ /var/www/aleeclub-site/
   ```
2. Copy `nginx-aleeclub-site.conf` to `/etc/nginx/sites-available/aleeclub-site`, replace `SITE_DOMAIN`, then:
   ```bash
   ln -s /etc/nginx/sites-available/aleeclub-site /etc/nginx/sites-enabled/aleeclub-site
   nginx -t && systemctl reload nginx
   certbot --nginx -d SITE_DOMAIN -d www.SITE_DOMAIN
   ```
3. For the "Open right now" live auditions block, add `https://SITE_DOMAIN,https://www.SITE_DOMAIN`
   to `ALLOWED_ORIGINS` in the backend `.env` and restart `aleeclub.service`.
   Without it the site still works; the block just stays hidden.

Content (winners, star achievers, testimonials) lives in `js/data.js`.
