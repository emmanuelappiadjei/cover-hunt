# Cover Hunt

A GeoGuessr-style game: get dropped near the spot where an album cover was shot, explore in Google Street View, drop a pin where you think it is, and see how close you got. One shot per cover, ranked on a shelf of cover art.

## Setup

1. **Google Maps API key.** In Google Cloud, enable the **Maps Embed API** (free, unlimited). Optional: also enable the **Street View Static API** so drops land on a street with imagery (the game only uses its metadata lookup).
2. **Restrict the key** to those APIs and to your site's address (`https://<your-username>.github.io/*`).
3. Open the site, click **Settings**, and paste the key. It's saved in your browser only, never in this repo.

## Adding covers

Edit `covers.js`. Each cover needs a title, artist, year, a short clue, the `lat`/`lng` where the photo was taken, and a `heading` for the real-spot view. Check every location in Street View before filming.

Cover art is added in the game (click **Add cover art**, paste, or drop an image) and stays in your browser.

## Saving

Results are stored in your browser. Use **Settings → Export results** to back them up.

## Hosting

GitHub Pages: repo **Settings → Pages → Deploy from a branch → `main` / root**.
