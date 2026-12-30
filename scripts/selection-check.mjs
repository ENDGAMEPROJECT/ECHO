#!/usr/bin/env node
/**
 * The suspect accounts a player is asked about must be the same accounts when
 * they come back to the page. A classroom pass found that any room showing a
 * number other than five re-drew the list on every visit, erasing the answers
 * already given — the restore compared against a hard-coded 5.
 *
 * Run: npm run check:selection
 */
import { restoreSelection, wantedCount } from '../src/pages/Admin/selection.js';

const users = ['bot1', 'bot2', 'bot3', 'ana', 'luis'].map((username) => ({ username }));
const problems = [];
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${ok ? '✅' : '✗ '} ${name}`);
  if (!ok) problems.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
};
const names = (rows) => (rows ? rows.map((r) => r.username) : null);

/* The room as it ships: five accounts, kept. */
check('five accounts are kept',
  names(restoreSelection(['bot1', 'bot2', 'bot3', 'ana', 'luis'], users, wantedCount(3, 2))),
  ['bot1', 'bot2', 'bot3', 'ana', 'luis']);

/* The reported room: four accounts, which used to be re-drawn every visit. */
check('four accounts are kept too',
  names(restoreSelection(['bot1', 'bot2', 'bot3', 'ana'], users, wantedCount(3, 1))),
  ['bot1', 'bot2', 'bot3', 'ana']);

check('six accounts are kept too',
  names(restoreSelection(['bot1', 'bot2', 'bot3', 'ana', 'luis'], users, wantedCount(3, 2))),
  ['bot1', 'bot2', 'bot3', 'ana', 'luis']);

/* A saved list that no longer fits is dropped, so the room re-draws once. */
check('a list from different settings is dropped',
  restoreSelection(['bot1', 'bot2', 'bot3', 'ana'], users, wantedCount(3, 2)), null);

check('a list naming an account that is gone is dropped',
  restoreSelection(['bot1', 'bot2', 'ghost'], users, wantedCount(2, 1)), null);

check('nothing saved means nothing to restore',
  restoreSelection(null, users, wantedCount(3, 2)), null);

if (problems.length) {
  console.error(`\n✗ ${problems.length} case(s) wrong:\n`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('\n✅ the accounts a player answered about are the accounts they come back to.');
