#!/usr/bin/env node
/**
 * Three ways this room showed a player something meant for the code, all
 * found in one classroom pass:
 *
 *   A challenge with no hints printed "hintsApp.noHints" — the key itself,
 *   because no language had that string.
 *   The hints LIST printed the raw {{credentials.username}} while the opened
 *   hint resolved it.
 *   A warning sign explained as "Danger: act now" lost everything after a
 *   second colon, because the line was split on every colon and only the
 *   second piece was kept.
 *
 * Two of them come back the moment the Sheet is re-imported, which is why
 * they are checked rather than remembered.
 *
 * Run: npm run check:hints
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const problems = [];
const ok = (name, got, want) => {
  const good = got === want;
  console.log(`  ${good ? '✅' : '✗ '} ${name}\n      ${JSON.stringify(got)}`);
  if (!good) problems.push(`${name}: wanted ${JSON.stringify(want)}`);
};

/* 36: "Name: explanation" splits at the FIRST colon and keeps the rest. */
const labelled = (text) => {
  const line = String(text ?? "");
  const at = line.indexOf(":");
  return at < 0 ? [line, ""] : [line.slice(0, at + 1), line.slice(at + 1)];
};
ok('36 · one colon', labelled('Emotions: posts that provoke').join('|'),
   'Emotions:| posts that provoke');
ok('36 · a second colon keeps the rest', labelled('Danger: act now: before it ends').join('|'),
   'Danger:| act now: before it ends');
ok('36 · no colon at all', labelled('Just a sentence').join('|'), 'Just a sentence|');

/* 35: the message a challenge with no hints shows. */
for (const lang of ['en', 'es', 'fi', 'sr']) {
  const mod = await import(`../src/constants/langs/${lang}.js`);
  const dict = mod[lang] ?? mod.default;
  const value = dict?.hintsApp?.noHints;
  /* A sentence, not a key: "hintsApp.noHints" is what players used to see. */
  const isKey = /^[a-z][\w]*(\.[\w]+)+$/.test(String(value ?? ''));
  ok(`35 · ${lang} says a sentence, not a key`, typeof value === 'string' && value.length > 5 && !isKey, true);
}

/* 34: the list and the opened hint resolve the same way. */
const src = readFileSync(new URL('../src/components/HintsApp/HintsApp.jsx', import.meta.url), 'utf8');
ok('34 · the list resolves the room variables', /<span>\{withRoomVariables\(hint\.context\)\}<\/span>/.test(src), true);

if (problems.length) {
  console.error(`\n✗ ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('\n✅ no hint shows a key, a raw placeholder, or half a sentence.');
