# The Closet Edit

A private, photo-led outfit guide built as a static web application. Filter curated combinations by weather and activity, browse an encrypted closet, save looks locally, and explore wardrobe-role suggestions.

## Privacy model

Personal records and every garment image are encrypted with AES-256-GCM before publication. The key is not committed or served by this site. It is supplied in a private URL fragment, which is not included in HTTP requests. The browser uses Web Crypto to decrypt locally. The app has no analytics, third-party scripts, external fonts, or account credentials. Favorites contain only opaque look IDs in browser storage. Locking clears the displayed closet and removes the fragment.

The private link is a bearer link: anyone intentionally given it can unlock its published snapshot. Do not place that link, its key, plaintext data, or source photos in this repository.

## Operation

Serve the repository root over HTTPS (localhost is usable for development). Outfit data is a dated inventory snapshot, not an automatic live Google Sheets integration. New inventory changes require a refreshed encrypted publication. All private build inputs and encryption material are kept outside this repository.

`wardrobe.bin` and the files under `media/` use a 12-byte random IV followed by the AES-GCM ciphertext/tag. Garment references and image mappings are inside the encrypted bundle. No backend or API key is needed.

The guide provides styling ideas, not fit or weather-performance certification. Missing photographs are labeled instead of replaced with invented garment photos.

## Default local weather

After the closet is unlocked, current Sacramento weather is loaded from Open-Meteo: feels-like temperature, precipitation/weather code, and wind. The request sends city coordinates only, no closet contents or unlock fragment, and omits credentials and referrers. A manual weather change takes priority over an in-flight response. Activity selection does not turn off local weather. The city-weather button refreshes/restores the local forecast; Start fresh returns to Sacramento. Failures keep the current filters and show a retry state rather than pretending they are live weather.
