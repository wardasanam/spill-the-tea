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

## Secure shared café (live backend)

The production build connects to the Tea-Confessions Firebase web app via anonymous Firebase Authentication, which is already enabled. Development without an explicit Firebase configuration remains local demo mode. No service-account key or admin token is in the client.

- `firestore.rules` must be deployed before publishing this production build.
- Fresh data lives in `teaLivePostsV1`; older collections remain denied. Existing local/private demo notes are **not** migrated to the shared feed.
- Comments are separate documents. Rules prevent authorship spoofing, edits or deletion of other users' content, tampering with another visitor's votes and reactions, and new content without an atomic server-time rate gate.
- The feed is limited to 50 active posts, 80 recent comments per post, 250 reactions/votes per item. Feed cutoff is refreshed every 60 seconds with a 90-second safety buffer; notes may disappear from the feed slightly early. Direct reads of expired notes and their comments are denied. Expired records and orphaned comments are retained until an administrator deletes them; automatic deletion is not configured.
- Images are capped at 100 KiB for live posts. Poll options and expiration are immutable after publishing.
- Reports are created privately in `teaLiveReportsV1`; review in the Firebase console as project owner. No visitor gets moderation privileges.
- Anonymous Firebase accounts are pseudonymous, not completely untraceable. The free Spark plan has quotas. Before high-traffic use, enable App Check, stronger abuse controls, automated moderation/retention, and test with the Firebase emulator. Per-UID cooldown does not prevent attackers creating multiple accounts.

### Rollout/verification

1. Deploy the restrictive rules (never use test mode).
2. Build with `npm run build` and deploy `dist` to the existing GitHub Pages branch.
3. In two separate browser profiles, enter the café, post a harmless test note and check that it appears in the second profile without reloading. Check comments, reactions and polls; confirm that editing/deleting another user's content is denied, and delete the test note from its creator session.
4. For rollback, restore the previous Pages build and publish deny-all Firestore rules. Do not delete the database.
