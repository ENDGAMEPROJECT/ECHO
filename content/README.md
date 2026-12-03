# Content bundles

A folder served next to `index.html` that replaces the content this app was
built with, so the same build can run somebody else's room.

**Opt-in by presence.** With no `content/` folder — the published site, a local
`npm run dev` — nothing changes: the app runs on the data compiled into it. A
bundle that is missing, partial or malformed is ignored rather than fatal.

```
content/
  room.json              the room: languages, timer, credentials, sampling, video, branding
  locales/<lang>.json    every interface string
  accounts/<lang>.json   the accounts of challenge 1
  posts/<lang>.json      their posts, with comments
  posts-echo.json        the official account's posts
  feed.json              the educational feed
  hints.json             hints, grouped by challenge
  challenge2/<lang>.json the phrase to reconstruct
  challenge3/<lang>.json the cases
  final.json             the community-note statements
```

`schema.json` here describes all of it — field by field, with the rules that
make a room playable. It is the contract the authoring tool reads.

## Writing content that follows its own settings

A hint that spells out the password goes stale the moment the password changes.
Any text in a bundle — a hint, a locale string, a briefing — may instead say:

```
{{credentials.username}}   {{credentials.password}}   {{appName}}
```

Text that names nothing is left exactly as written.

## Deployment settings

`config.json`, beside `index.html`, is read at run time and is *not* content:
it holds the things an installation owns, so a room can be shared without them.

```json
{
  "platform": "standalone",
  "router": "history",
  "xapi": { "endpoint": "https://your-lrs/data/xAPI", "auth": "Basic …" }
}
```

Leave `xapi` out and the room reports nothing. Anything in this file is readable
by whoever opens the room, so use a write-only LRS key. `router: "hash"` suits a
host that cannot rewrite unknown paths to `index.html` — Moodle, a plain file
server, a USB stick.
