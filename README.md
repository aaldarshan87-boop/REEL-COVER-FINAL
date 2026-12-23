# Reel Covers

Log in to your Instagram accounts, see your posted reels, and slide each one to pick its new cover. No uploading of reels.
Instagram's API cannot save a new cover, so the last step is done in the Instagram app: the site opens the exact reel and tells you the exact time of the frame.

## 1. Put it online
You need a server with Docker and nginx, and a subdomain pointing to it.

    unzip reel-covers.zip && cd reel-covers
    docker compose up -d --build
    docker compose logs

The log shows a **SETUP CODE**. Copy `nginx.conf.example` into your nginx sites, change the domain, reload nginx, then add https:

    sudo certbot --nginx -d covers.example.com

Without Docker: Node 20.12 or newer, then `node server.js`. On Railway: add a volume at `/data` and the variable `RAILWAY_RUN_UID=0`.

## 2. Set it up
Open your https address, enter the setup code and choose a username and site password. Or set the `SITE_USERNAME` and `SITE_PASSWORD` variables (the username is `admin` if only the password is set). The Setup page then takes you through the Meta app, the App ID and Secret, and adding your Instagram accounts. The code changes on every restart until a password is set.

Your Instagram accounts must be Business or Creator accounts and must be added to your Meta app. App Review is not needed for accounts you own.

## 3. Use it, best on your phone
1. Choose an account. Its posted reels appear.
2. Slide to the frame you want, or press **Pick best frame for all**.
3. Press **Save cover** (optional) and **Open reel**.
4. In Instagram: ⋯, Edit, Edit cover. Go to the time shown, or choose the saved picture. Save.
5. Come back and press **Yes, next reel**.

## Good to know
- Instagram does not share the video of some reels, often because of licensed music. For those, choose the video file from your device or pick the frame inside Instagram.
- A login lasts 60 days. The site renews it by itself while it is running.
- **Invalid redirect_uri**: the address in Meta must be identical to the one on the Setup page.
- Forgot the site password? Put `SITE_PASSWORD=...` in a `.env` file and run `docker compose up -d`.

The App Secret and account logins are stored encrypted in the `covers-data` volume. The site only reads from Instagram.

Made By Dev Pavasiya
