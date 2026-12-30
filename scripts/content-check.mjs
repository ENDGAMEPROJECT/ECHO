#!/usr/bin/env node
/**
 * Checks on the content the room is built from — the parts that come out of
 * the translation Sheet and are therefore rewritten in full by
 * `npm run update-i18n`.
 *
 * Both checks exist because of a bug that reached a classroom:
 *
 *   A hint for the Community Note told players to pick "exactly two correct
 *   statements" in all four languages, while the room asks for as many as the
 *   statements file marks correct — five. The hint was a second source of
 *   truth, and it drifted.
 *
 *   The English `aiVerifyPage.postDate` held a raw ISO timestamp
 *   (2025-12-11T00:00:00.000Z), which the post shows verbatim: the Sheet cell
 *   had been formatted as a date, so the export serialised it.
 *
 * Fixing the generated files is not enough — the next import brings both
 * back — so these run as a check instead of living in anyone's memory.
 *
 * Run: npm run check:content
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['en', 'es', 'fi', 'sr'];
const problems = [];
const fail = (what) => problems.push(what);

/* ---- the dictionaries, as the app imports them ---- */
const dictionaries = {};
for (const lang of LANGS) {
  const mod = await import(path.join(ROOT, `src/constants/langs/${lang}.js`));
  dictionaries[lang] = mod[lang] ?? mod.default;
}
const hints = JSON.parse(readFileSync(path.join(ROOT, 'src/components/HintsApp/HintsData.json'), 'utf8'));
const statements = JSON.parse(readFileSync(path.join(ROOT, 'src/pages/CommunityNote/CommunityNoteStatements.json'), 'utf8'));

/* ---- 1. No interface string is a machine timestamp ----
   Every value in these files is shown to a player as it stands. A Sheet cell
   formatted as a date exports as an ISO string, which reads as a bug on the
   page: "2025-12-11T00:00:00.000Z" where a date should be. */
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const walk = (value, trail, visit) => {
  if (typeof value === 'string') visit(value, trail);
  else if (Array.isArray(value)) value.forEach((item, i) => walk(item, `${trail}[${i}]`, visit));
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) walk(item, trail ? `${trail}.${key}` : key, visit);
  }
};
for (const lang of LANGS) {
  walk(dictionaries[lang], '', (text, trail) => {
    if (ISO.test(text.trim())) fail(`${lang}: "${trail}" is a raw timestamp (${text.trim()}) — the page shows it as it is`);
  });
}

/* ---- 2. Nothing names how many statements to pick ----
   CommunityNote.jsx counts the statements marked correct and tells the player
   the number itself, so a hint that repeats it is a copy that can disagree —
   and a room with its own statements (a content bundle) changes the count
   without touching any hint. */
const COUNT_WORDS = {
  en: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
  es: ['una', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'],
  fi: ['yksi', 'kaksi', 'kolme', 'neljä', 'viisi', 'kuusi', 'seitsemän', 'kahdeksan', 'yhdeksän'],
  sr: ['jednu', 'dve', 'tri', 'četiri', 'pet', 'šest', 'sedam', 'osam', 'devet'],
};
/* The word for the thing being counted, so "two minutes" elsewhere in a hint
   is not mistaken for a count of statements. */
const STATEMENT_WORDS = /(statement|afirmaci|väit|tvrdnj)/i;

/* The same mistake, one screen earlier: the Moderator Form is told how many
   statements to ask for (`count` is passed to t()), but the text used to spell
   "five" out, so a teacher who changed the list got a form asking for a number
   nobody could satisfy. */
for (const lang of LANGS) {
  const required = (statements[lang] ?? []).filter((s) => s.correct).length;
  const text = String(dictionaries[lang]?.playerOnboarding?.moderatorFormDescription ?? '');
  const words = COUNT_WORDS[lang].join('|');
  const named = text.match(new RegExp(`\\b(\\d+|${words})\\b`, 'i'));
  if (named && !text.includes('{{count}}')) {
    fail(`${lang}: the Moderator Form says "${named[1]}" where the room counts the statements itself `
      + `(${required} are marked correct) — use {{count}}, which the form already passes in`);
  }
}

for (const lang of LANGS) {
  const correct = (statements[lang] ?? []).filter((s) => s.correct).length;
  for (const [index, hint] of (hints[lang]?.['4'] ?? []).entries()) {
    const clue = String(hint.clue ?? '');
    if (!STATEMENT_WORDS.test(clue)) continue;
    const words = COUNT_WORDS[lang].join('|');
    const named = clue.match(new RegExp(`\\b(\\d+|${words})\\b(?=[^.!?]*(statement|afirmaci|väit|tvrdnj))`, 'i'));
    if (named) {
      fail(`${lang}: puzzle 4 hint #${index + 1} says "${named[1]}" where the room counts the statements itself `
        + `(${correct} are marked correct) — say that the form tells the player how many`);
    }
  }
}

/* ---- 3. No text hands out the login as a literal ----
   The room's username and password are settings a teacher changes, and the
   game fills them into any text written {{credentials.username}} /
   {{credentials.password}}. Spelled out instead, the briefing and the hints
   go on giving last term's login, and players are locked out of a room whose
   password works perfectly. */
const DEFAULTS = { 'credentials.username': 'echo', 'credentials.password': 'MintAI_mod' };
const literal = (value) => new RegExp(`(^|[^A-Za-z0-9_])${value}([^A-Za-z0-9_]|$)`);

for (const lang of LANGS) {
  const brief = String(dictionaries[lang]?.messagesApp?.messages?.missionBrief?.content ?? '');
  for (const [name, value] of Object.entries(DEFAULTS)) {
    if (literal(value).test(brief)) {
      fail(`${lang}: the mission brief writes "${value}" out. Use {{${name}}}, which the room fills in.`);
    }
  }
  for (const [group, list] of Object.entries(hints[lang] ?? {})) {
    for (const [index, hint] of (list ?? []).entries()) {
      const clue = String(hint?.clue ?? '');
      for (const [name, value] of Object.entries(DEFAULTS)) {
        if (literal(value).test(clue)) {
          fail(`${lang}: hint ${group}#${index + 1} writes "${value}" out. Use {{${name}}}.`);
        }
      }
    }
  }
}

/* ---- say so ---- */
if (problems.length) {
  console.error(`✗ ${problems.length} problem(s) in the room's content:\n`);
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('\nThese files are regenerated by `npm run update-i18n`, so fix the translation');
  console.error('Sheet as well — otherwise the next import brings the problem back.');
  process.exit(1);
}
const counts = LANGS.map((l) => `${l}:${(statements[l] ?? []).filter((s) => s.correct).length}`).join(' ');
console.log(`✅ no raw timestamps in ${LANGS.length} dictionaries, and no hint names a statement count (correct statements — ${counts}).`);
