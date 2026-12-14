# MeetCue

A personal music taste tool for GitHub Pages. Open the [live app](https://distilledoreo.github.io/MeetCue/) and select audio files from your device, or choose a private .meetcue library. Everything you select stays in that browser's IndexedDB. Use the same browser and site to continue. Export the profile before clearing browser data.

- Rate with swipe or arrow keys. Down skips without recording a preference.
- Use Duels to compare songs in small batches. A and B pick the song, 1 and 2 play it.
- Match is a percentile in this library. The model is local regularized logistic regression over ratings and song differences.
- Device imports use browser audio measurements. Portable packs use precomputed features, artwork and short audio clips. Device files and packs have separate voting histories.
- The static version does not run a Python server, fetch charts or synchronize across devices. Browser storage limits apply.

To run locally, serve this directory with a static HTTP server on localhost. Do not commit your personal library or exports.
