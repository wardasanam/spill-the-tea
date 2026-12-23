# Spill the Tea — The Confession Café (updated)

An immersive React/Three.js anonymous confession café. This is an update of the supplied original app, not a replacement with an unrelated template.

## Run locally

Requires Node.js 18+ (Node.js 20+ recommended).

```sh
npm ci
npm run dev
```

Open the URL Vite prints. For a production build run `npm run build`. The included `dist/` folder is a ready-built static site; serve it with a web server, rather than opening index.html directly. Vite uses relative asset paths, so the build is suitable for GitHub Pages project paths.

## What changed

- Three.js r128 bundled with the project instead of relying on a global CDN script.
- More detailed nighttime city window, window-local precipitation, plant leaves and soft lamp glows.
- Better mobile pointer controls, tap/drag separation, wall camera fitting, a text-based note reading alternative, and lightweight mode.
- Stable 3D note textures instead of rebuilding them every second; frame-rate-independent camera easing, lower mobile DPR/shadow sizes and geometry/material/texture cleanup.
- Reduced-motion support and keyboard focus styling; the no-WebGL fallback now lets people enter the café.
- Local demo profile, confessions, drafts, bookmarks and other preferences are persisted in localStorage. Demo storage is device-specific, not cloud storage, and browser quota can limit large files.
- Post/comment reactions toggle; Firestore vote/comment/reaction writes use transactions. Comment edits and deletes are persisted in live mode, and failed publishes no longer claim success.
- Existing café themes, stations, feed, search, filters, polls, tea counter, stickers, expiring notes, sounds and community rooms remain in the app.

## Optional Firebase setup

Default mode is a local demo. The app does not require credentials to run.
Copy .env.example to .env.local, set the public Firebase web-app configuration, and enable the appropriate authentication provider. The inherited Firestore collection path is `artifacts/{appId}/public/data/confessions`.

**Important:** this is not a production-secured anonymous social network. Real deployment requires separate server-enforced authorization, rules tested for ownership and permissible interactions, abuse prevention/rate limits, server-side moderation, privacy-preserving identity, storage, and scheduled cleanup of expired documents. The client-side rate limit and expiry, anonymous aliases, demo local reports and UI ownership checks are not a security boundary. Do not deploy permissive Firestore rules. Live Firebase was not tested against a real project or supplied credentials. The app's bundled external font request may fall back to system fonts if unavailable.

The standalone `src/App.jsx` is the primary updated source. It needs the dependencies and Tailwind styling in this project; it is not a standalone HTML file.
