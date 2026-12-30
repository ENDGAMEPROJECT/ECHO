#!/usr/bin/env node
/**
 * What the room accepts, and from whom.
 *
 *   The warning-sign quiz asked which signs give a bot away and checked only
 *   that the mandatory ones were ticked — so ticking all five always passed,
 *   which is an answer that answers nothing.
 *
 *   At 00:00 the room tells players to go to the final challenge, and the
 *   button stayed locked behind challenges 1-3, so a class that ran out of
 *   time was shut out of the challenge the lesson ends on.
 *
 * Run: npm run check:grading
 */
const KEYS = ['abnormalRatio', 'recentAccount', 'temporalActivity', 'targetAudience', 'emotions'];

/* A bot that shows three signs, two of them mandatory. */
const account = {
  abnormalRatio: { value: true, mandatory: true },
  recentAccount: { value: true, mandatory: true },
  temporalActivity: true,
  targetAudience: false,
  emotions: { value: false },
};

const correct = KEYS.filter((k) => {
  const i = account[k];
  return i && typeof i === 'object' && 'value' in i ? i.value === true : i === true;
});
const mandatoryMissing = (picked) => KEYS.filter((k) => {
  const i = account[k];
  return i && typeof i === 'object' && i.mandatory === true && !picked.includes(k);
});

const verdict = (picked) => {
  if (!picked.length) return 'nothing selected';
  const wrong = picked.filter((p) => !correct.includes(p));
  const right = picked.filter((p) => correct.includes(p));
  if (mandatoryMissing(picked).length || wrong.length) {
    return (wrong.length || right.length === 0) ? 'wrong' : 'partial';
  }
  return 'accepted';
};

const cases = [
  ['ticking every box', KEYS, 'wrong'],
  ['the signs the account shows', correct, 'accepted'],
  /* Only the mandatory ones have to be found; the others are optional, so
     this is a complete answer rather than a partial one. */
  ['the two mandatory ones only', ['abnormalRatio', 'recentAccount'], 'accepted'],
  ['one mandatory missing', ['abnormalRatio', 'temporalActivity'], 'partial'],
  ['a sign it does not show', ['abnormalRatio', 'recentAccount', 'temporalActivity', 'emotions'], 'wrong'],
  ['nothing at all', [], 'nothing selected'],
];
let bad = 0;
for (const [name, picked, want] of cases) {
  const got = verdict(picked);
  console.log(`  ${got === want ? '✅' : '✗ '} warning signs · ${name} → ${got}`);
  if (got !== want) bad++;
}

/* ---- who may open the final challenge ---- */
const gate = ({ c1, c2, c3, finalDone, instructionsRead, expired }) => {
  if (expired && !finalDone) return null;
  if (!c1 || !c2 || !c3) return 'completeAllChallenges';
  if (!finalDone && !instructionsRead) return 'readMessageChallengeFinal';
  return null;
};
const open = (s) => gate(s) === null;

const gateCases = [
  ['mid-run, nothing solved', { c1: false, c2: false, c3: false, expired: false }, false],
  ['mid-run, 1-3 solved, brief unread', { c1: true, c2: true, c3: true, instructionsRead: false, expired: false }, false],
  ['mid-run, ready', { c1: true, c2: true, c3: true, instructionsRead: true, expired: false }, true],
  ['time up, nothing solved', { c1: false, c2: false, c3: false, expired: true }, true],
  ['time up, brief unread', { c1: true, c2: true, c3: true, instructionsRead: false, expired: true }, true],
  ['time up, already finished', { c1: true, c2: true, c3: true, finalDone: true, instructionsRead: true, expired: true }, true],
];

for (const [name, state, want] of gateCases) {
  const got = open(state);
  console.log(`  ${got === want ? '✅' : '✗ '} final challenge · ${name} → ${got ? 'open' : 'locked'}`);
  if (got !== want) bad++;
}

if (bad) {
  console.error(`\n✗ ${bad} case(s) wrong.`);
  process.exit(1);
}
console.log('\n✅ a right answer is accepted, a complete-but-wrong one is not, and time running out opens the ending.');
