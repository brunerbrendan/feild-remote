# Field Remote

An installable phone app (a PWA) for running irrigation sites on SmartLink-connected
controllers. It's an unofficial app, not made or endorsed by Weathermatic.

It has four tabs: **Sites**, **Walk-Site** (run zones from the field), **Alerts** (alerts and
inspections) and **Reports** (water used against budget).

Right now it runs on **sample data**. Nothing real is touched until you add a SmartLink
developer key and fill in the endpoints (see "Connecting to SmartLink" below).

```
docs/      the phone app: plain HTML, CSS and JavaScript, no build step.
           GitHub Pages serves this folder.
  api.js   the only file that knows where data comes from (sample or SmartLink)
server/    optional Node server for live SmartLink data; keeps your key off the phone
```

## Host it on GitHub Pages (free)

1. On github.com, click **New repository**. Name it `field-remote`, choose **Public**
   (Pages is free for public repositories), and create it.
2. On the new repository's page, click **uploading an existing file**. Drag in everything
   inside this folder: `docs`, `server`, `README.md` and `.gitignore`. Then click
   **Commit changes**.
3. Go to **Settings › Pages**. Under **Build and deployment**, set Source to
   **Deploy from a branch**, Branch to **main**, and folder to **/docs**. Click **Save**.
4. Wait a minute or two, then refresh that page. It shows your address:
   `https://<your-username>.github.io/field-remote/`

## Put it on your phone

Open your Pages address on your phone, then:

- **iPhone:** in Safari, tap Share › **Add to Home Screen**
- **Android:** in Chrome, tap the ⋮ menu › **Install app**

It opens full screen with its own icon. Once opened, the screens load even without signal.

To update the app later, upload the changed files to the repository the same way. Pages
republishes within a minute or two; close and reopen the app to get the new version.

## Try it on your computer instead

You need Node 18 or newer. No `npm install` is needed.

```
cd server
node server.js
```

Then open http://localhost:8080.

## Connecting to SmartLink

GitHub Pages only serves files, and everything in a public repository is public. So the
SmartLink developer key must **never** go into this repository. Live data needs a small
server that holds the key: the one in `server/` (run on any Node host such as Render or
Railway), or an equivalent serverless function.

1. **Get access from Weathermatic.** Ask your account manager for a SmartLink API developer
   key and the API documentation.
2. **Fill in the endpoints.** In `docs/api.js`, find `FILL THIS IN FROM WEATHERMATIC'S API
   DOCUMENTATION`. Each action (`listSites`, `startZone`, `setRainHold`…) gets one function
   that returns the request to make, for example:

   ```js
   startZone: (siteId, zoneId, minutes) => ({ method: 'POST', path: `/…/${siteId}/…`, body: { … } }),
   ```

   Then shape SmartLink's answers in `FROM_API` to match the sample data in the same file,
   which documents every field the screens use. Actions left as `null` show "Not connected
   yet" in the app instead of calling a guessed address.
3. **Run the server** with `SMARTLINK_API_BASE`, `SMARTLINK_API_KEY`,
   `SMARTLINK_KEY_HEADER` (whatever header the docs name), `APP_USER` and `APP_PASSWORD`
   set in the host's settings, not in a file in this repository. Setting the key switches
   the app it serves to live data automatically.

Test live mode on one site first, with someone at the controller, before you rely on it.

## Security notes

- Never commit a real key or password. `.gitignore` keeps a local `server/.env` out of Git.
- The developer key lives only on the server. The phone never sees it.
- In live mode the server refuses to start without `APP_USER` / `APP_PASSWORD`, and asks
  for them on every device. Anyone with that sign-in can run valves, so share it carefully
  and only over HTTPS.
- Starting programs and setting a rain hold ask for confirmation first.
