# MeetCue

A personal music taste tool for GitHub Pages. Open the [live app](https://distilledoreo.github.io/MeetCue/) and select audio files from your device, or choose a private .meetcue library. Everything you select stays in that browser's IndexedDB. Use the same browser and site to continue. Export the profile before clearing browser data.

- Rate with swipe or arrow keys. Down skips without recording a preference.
- Use Duels to compare songs in small batches. A and B pick the song, 1 and 2 play it.
- Match is a percentile in this library. Libraries exported after a catalog scan on your PC use the taste model's forecast. Otherwise Match comes from local regularized logistic regression over ratings and song differences.
- Device imports use browser audio measurements. Portable packs use precomputed features, artwork and short audio clips. Device files and packs have separate voting histories.
- The static version does not run a Python server, fetch charts or synchronize across devices. Browser storage limits apply.

## Discover tab

Discover shows songs ranked by the taste model from MeetCue on your PC:
- **New music:** songs you haven't played from catalogs combed on the PC. The best 300, spread across artists, have previews and a plus button that adds them to your library for rating.
- **Your history:** what the model would have forecast before you first played each song.
- **Library:** your library tracks, ranked.

The rankings, history and clips travel inside your private .meetcue file and are never added to this repository. Catalog scans and model training run only on the PC. After a new scan, export a fresh library and open it here; votes for the same tracks carry over. Hidden artists and added suggestions are saved in this browser.

**Export playlist** saves the top songs of any Discover list as a CSV (title, artist, album, ISRC, Deezer link) or a text list. Upload the CSV to a playlist transfer service such as TuneMyMusic or Soundiiz to make a Spotify, Apple Music or YouTube Music playlist.

To run locally, serve this directory with a static HTTP server on localhost. Do not commit your personal library or exports.

## Blind listening

[Blind listening](https://distilledoreo.github.io/MeetCue/discover.html) works without importing a library. Each round offers six Apple music previews. Clip identities are hidden until a response. Choose Know it for familiar songs or Skip when unsure. Only Like and Pass inform the model. The pre-vote score is a rank in the available catalog, not a probability. The discovery export includes that rank.

Discovery audio streams from Apple when you tap Play. Preview availability varies by region and time. The public catalog contains preview links and sound descriptors, no recordings or personal votes. Opening a .meetcue library in the same browser incorporates discovery ratings. Ordinary device files use different descriptors and remain separate.
