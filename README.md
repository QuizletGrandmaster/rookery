# Rookery — multiplayer chess club

A static chess site (no build step) with accounts, ratings and game history stored in **Firebase**.
Play people online, play 14 Stockfish bots, 4 coaches, puzzles, an opening trainer, game review with
chess.com-style move classifications, 40 colour schemes, 17 fonts, 42 piece sets and 26 boards.

Without a Firebase config it runs in **demo mode** (data stays in the browser, multiplayer works only
between tabs of the same browser) — handy for trying it locally:

```bash
python3 -m http.server 3100   # then open http://localhost:3100
```

## 1. Create the Firebase project (free Spark plan is enough)

1. <https://console.firebase.google.com> → **Add project**.
2. **Build → Authentication → Get started**, then enable **Email/Password**, **Google** and **Anonymous** (guest play).
3. **Build → Firestore Database → Create database** (production mode, any region).
4. **Project settings → Your apps → Web (`</>`)** → register an app and copy the config object.
5. Paste it into [`firebase-config.js`](firebase-config.js).
6. Deploy the rules (needs the [Firebase CLI](https://firebase.google.com/docs/cli): `npm i -g firebase-tools`):

```bash
firebase login
firebase use --add            # pick your project
firebase deploy --only firestore:rules
```

7. **Authentication → Settings → Authorized domains**: add the domain you publish on (e.g. `YOURNAME.github.io`).

### Optional: expire old live-game data
Live-game message documents carry an `exp` timestamp. In **Firestore → TTL**, add a policy on field `exp` for the collection groups `msgs` so they clean themselves up.

## 2. Publish

**GitHub Pages** (workflow included): push to `main`, then **Settings → Pages → Source: GitHub Actions**.
The site appears at `https://YOURNAME.github.io/REPO/`.

**Firebase Hosting**: `firebase deploy --only hosting` (uses `firebase.json`).

## What is stored where

| Data | Location |
|---|---|
| Username (unique, case-insensitive) | `usernames/{lowercase}` → `{uid}` |
| Profile: name, ratings per time control, rating deviation, W/L/D | `users/{uid}` (readable by signed-in users) |
| Finished games (online, bots, coaches) | `users/{uid}/games/{id}` (owner only) |
| Settings, puzzle + opening progress | `users/{uid}/private/kv` (owner only) |
| Who is online / seeking | `presence/{uid}` |
| Game offers | `inbox/{uid}/msgs` |
| Live games and spectating | `games/{id}` + `games/{id}/msgs` |

## Honest limitations

* **Ratings are computed in the browser.** `firestore.rules` caps how far a rating may move per write and
  validates its shape, but with no server code (Cloud Functions need the paid Blaze plan) a determined cheater
  can still edit their own rating. Treat it as a friendly club, not a ranked ladder. Moving rating updates to a
  Cloud Function that reads the finished game is the proper fix.
* Live-game rules only check that the writer is a player; move legality is verified by each client.
* The Firebase config in `firebase-config.js` is public by design — security comes from the rules.
* Firestore listens on all of `presence`, which is fine for a small club but would need paging at scale.

## Local testing without a Firebase project

`?sdk=mock` swaps the Firebase SDK for an in-browser mock (`tests/mock-firebase`) so you can exercise sign-up,
matchmaking and saving between two tabs: <http://localhost:3100/?sdk=mock>. It is a developer aid, not a security boundary.
To test the real rules, run the emulators: `firebase emulators:start --only auth,firestore` (needs Java) and set
`USE_EMULATOR = true` in `firebase-config.js`.

## Files

`index.html`, `style.css`, `app.js` (app), `backend.js` (Firebase auth/data/multiplayer), `board.js`, `book.js`,
`engine.js`, `sf.js`, `themes.js`, `vendor/chess.js`, `stockfish/`, `boards/`, `sets/`, `openings.json`, `puzzles.json`.

## Credits & licences

* Piece sets and board textures: [lichess.org](https://github.com/lichess-org/lila) assets (various open licences, e.g. Cburnett GPLv2+/CC-BY-SA; see the lila repo).
* Openings: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0). Puzzles: [lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
* Engine: [Stockfish](https://stockfishchess.org) (GPLv3; see `stockfish/COPYING.txt`) — because it is distributed with this site, the site's source must stay available under GPLv3-compatible terms.
* Rules/move generation: [chess.js](https://github.com/jhlywa/chess.js) (BSD-2).
