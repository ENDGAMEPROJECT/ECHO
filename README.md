# ECHO — Social Media Escape Room

An educational escape room about disinformation and artificial intelligence. The
player is a content moderator on ECHO, a fictional social network, and has
twenty minutes to work out which accounts are bots, which posts were written by
a machine, where AI is being misused, and what the community should be told.

**[Play it](https://endgameproject.github.io/ECHO/)** · four languages
(English, Spanish, Finnish, Serbian) · about 25 minutes · built for secondary
classrooms.

There is also an [Escapp version](https://iglue-project.github.io/ECHO/) for
teams, where the platform owns identity, the clock and puzzle verification.

---

## The game

1. The player signs in, picks a language, watches the briefing and answers a
   short pre-test.
2. A twenty-minute clock starts, and the security team unlocks the ECHO network.
3. Four challenges, each unlocked by reading its briefing in the Messages app.
4. The final community note is published, an outro plays, and a survey closes
   the session.

| # | Challenge | What the player does |
|---|-----------|----------------------|
| 1 | Suspicious accounts | Classify five sampled accounts — three bots, two humans — and say which indicators gave each bot away. |
| 2 | AI-generated content | Read a case, watch a short explainer, then rebuild the prompt a machine was given, word by word. |
| 3 | Incorrect uses of AI | Three cases of AI misuse; choose the reply a moderator should send. |
| 4 | Community note | Select the true statements and publish the note. |

The desktop around the network holds Messages (briefings), Files, and Hints —
which are unlocked per challenge and logged, so you can see where a class got
stuck.

## Run it

Node 20.19+ (or 22.12+) and npm 9+.

```bash
git clone https://github.com/ENDGAMEPROJECT/ECHO
cd ECHO
npm install
npm run dev
```

| Command | What it does |
|---------|--------------|
| `npm run dev` | Development server |
| `npm run build` | Production build, relative base — runs from any path |
| `npm run build:gh-pages` | Build pinned to `/ECHO/` for GitHub Pages |
| `npm run deploy` | Build and publish to GitHub Pages |
| `npm run update-i18n` | Rebuild translations and game data from the master Excel |
| `npm run update-i18n-inverse` | Export the translations back to CSV for review |

## Changing the content

There are two ways, for two different people.

**The translation Sheet** is the source of truth for this repository.
`npm run update-i18n` downloads it and regenerates the interface strings, the
accounts and their posts, the feed, the challenge data, the hints and the
referenced images. Edits made by hand to `src/constants/langs/*.js` survive
until the next import and then vanish.

**A content bundle** lets someone run a different room on this same build
without touching the code. If a `content/` folder is served next to
`index.html`, the data in it is used instead of what was compiled in — the
rooms a teacher builds in the [authoring
tool](https://endgameproject.github.io/authoring-tool/) are exactly this.

It is opt-in by presence: with no such folder, nothing changes. A bundle that
is missing, partial or malformed is ignored and the app falls back to what it
was built with. See [`content/README.md`](content/README.md) for the layout and
`content/schema.json` for the field-by-field contract.

A bundle can carry the escape timer, the moderator login, how many accounts
challenge 1 samples, a video URL per language and the branding. Text in a
bundle may refer to those settings — `{{credentials.password}}` — so a hint
cannot contradict the room it belongs to.

## Configuring a deployment

`config.json`, beside `index.html`, is read at run time and holds what an
installation owns rather than what a room is:

```json
{
  "platform": "standalone",
  "router": "history",
  "xapi": { "endpoint": "https://your-lrs/data/xAPI", "auth": "Basic …" }
}
```

Leave `xapi` out and the room reports nothing. Anything in this file is
readable by whoever opens the room, so use a write-only LRS key.
`router: "hash"` suits a host that cannot rewrite unknown paths to
`index.html` — Moodle, a plain file server, a USB stick.

For local development the same settings can come from `.env` (see
`example.env`): `VITE_XAPI_ENDPOINT`, `VITE_XAPI_AUTH`, and `XLSX_URL` for the
Excel import. Vite inlines `VITE_` variables at build time, so a build made
with them carries them — prefer `config.json` for anything you publish.

## Deploying

`npm run build` produces a **relative** base, so the result runs from wherever
it is served: a subdirectory, a USB stick, or a platform that mounts it at a
path of its own. `npm run build:gh-pages` pins `/ECHO/` for the published site;
`public/404.html` and `public/_redirects` carry the SPA rewrite rules.

## Learning analytics

The app emits xAPI statements for the events that matter pedagogically: the
game starting and ending, each challenge started and completed, right and wrong
answers, profiles visited, hints consulted, and the final survey. Verbs and
activity ids live in `src/contexts/XAPIProvider.jsx`. Without an endpoint
configured, nothing is sent and the game plays normally.

## How it is built

React 18 + Vite, with MirageJS standing in for a backend so the whole room runs
as a static site. i18next handles the four languages; state is Context plus
targeted reducers.

```text
src/
  main.jsx              Boot: content bundle, config, router, providers
  App.jsx               Onboarding, session recovery, the desktop
  server.jsx            MirageJS routes and seeding
  content/              Optional content bundle and deployment config
  backend/db/           The accounts, posts and ECHO's own posts, per language
  components/           Desktop apps, the social network UI, onboarding
  pages/                One per challenge, plus feed, profile and post detail
  constants/langs/      Interface strings (generated from the Sheet)
  contexts/             Users, posts, messages, OS, stats, xAPI
content/
  schema.json           The content-bundle contract
  README.md             What a bundle holds and what it cannot change
```

Game progress lives in `sessionStorage`, so a reload resumes rather than
restarts.

## Funding & credits

<img src="docs/eu-cofunded-readme.png" alt="Co-funded by the European Union" height="60">

Produced within the **ENDGAME** project — *Escaping New Disinformation through
Gamified cross-border Media literacy Education* — at
<https://endgameproject.github.io/>.

Funded by the European Union. Views and opinions expressed are however those of
the author(s) only and do not necessarily reflect those of the European Union
or the European Education and Culture Executive Agency (EACEA). Neither the
European Union nor EACEA can be held responsible for them.

## Licence

Two licences, because this repository is a program and a set of teaching
materials in one:

| | Covers | Licence |
|---|---|---|
| **Code** | `src/`, `scripts/`, the build config | [EUPL-1.2](LICENSE) — the European Union Public Licence |
| **Content** | the room's text and translations, and the art and video under `public/` | [CC BY-NC-SA 4.0](LICENSE-CONTENT) |

**EUPL-1.2** for the code: it is the EU's own licence, OSI-approved, published in
all 24 official languages with every version equally authentic, and it carries a
compatibility clause so EUPL code can be combined with GPL, AGPL, MPL, EPL and
CC BY-SA work.

**CC BY-NC-SA 4.0** for the content: reuse, translate and remix it for teaching,
with attribution, non-commercially, sharing derivatives under the same terms.

> ECHO — Social Media Escape Room, by the ENDGAME project.
> Code under EUPL-1.2, content under CC BY-NC-SA 4.0.

All accounts, posts and events in the room are fictional. Third-party media
keeps its own licence; see the credits page an exported room ships with.
