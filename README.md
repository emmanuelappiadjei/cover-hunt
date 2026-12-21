# Cover Hunt

A GeoGuessr-style game: get dropped near the spot where an album cover was shot, explore in Google Street View, drop a pin where you think it is, and see how close you got. One shot per cover, ranked on a shelf of cover art.

## Setup

1. **Google Maps API key.** In Google Cloud, enable:
   - **Maps JavaScript API**: full Street View, so "Lock in here" knows where you're standing (Dynamic Street View has a free monthly allowance).
   - **Maps Embed API**: the Street View panes on the results screen (free, unlimited).
   - **Geocoding API**: looks up covers that are listed by address (free monthly allowance).
   - **Street View Static API**: optional, so drops land on a street with imagery (the game only uses its free metadata lookup).
2. **Restrict the key** to those APIs and to your site's address (`https://<your-username>.github.io/*`).
3. Open the site, click **Settings**, and paste the key. It's saved in your browser only, never in this repo.

## Adding covers

Edit `covers.js`. Each cover needs a title, artist, year, a short clue, the `lat`/`lng` where the photo was taken, and a `heading` for the real-spot view. Check every location in Street View before filming.

Cover art is added in the game (click **Add cover art**, paste, or drop an image) and stays in your browser.

## Saving

Results are stored in your browser. Use **Settings → Export results** to back them up.

## Hosting

GitHub Pages: repo **Settings → Pages → Deploy from a branch → `main` / root**.


## Price Check

Lives at `/price-check/`. Guess the price of each piece in a celeb fit. Add a photo of the fit by uploading, dropping or pasting a screenshot, or by pasting an image link. Photos and results are saved in your browser only. The starter fits are in `price-check/fits.js`, and that file includes the prices, so don't open it before you play.
