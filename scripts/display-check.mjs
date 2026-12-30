#!/usr/bin/env node
/**
 * What a teacher writes is what a player reads.
 *
 * The editor says a post's date and its like count appear as typed. The room
 * rewrote both: dates went through new Date(), which reads 17/07/2025 as an
 * invalid American date and answered with today; "500+" went through
 * parseFloat and came out as 500; a word came out as 0.
 *
 * The rule now: a machine value — a Date, an ISO timestamp, a plain number,
 * the room's own "4.8k" shorthand — is formatted for the player's language.
 * Anything else is something a person chose, and is shown as they wrote it.
 *
 * These are the same two functions the room uses, kept here as cases.
 *
 * Run: npm run check:display
 */
const MACHINE_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}|$)/;
const shown = (date) => {
  if (date == null || date === "") return "";
  const machine = date instanceof Date || MACHINE_DATE.test(String(date).trim());
  if (!machine) return String(date);
  const d = new Date(date);
  return isNaN(d.getTime()) ? String(date) : d.toLocaleDateString("en-GB", {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};
const formatLikes = (raw) => {
  if (raw == null || raw === "") return "0";
  let num = null;
  if (typeof raw === "number") num = raw;
  else {
    const s = String(raw).trim().toLowerCase();
    if (/^\d+(\.\d+)?$/.test(s)) num = Number(s);
    else if (/^\d+(\.\d+)?m$/.test(s)) num = parseFloat(s) * 1_000_000;
    else if (/^\d+(\.\d+)?k$/.test(s)) num = parseFloat(s) * 1_000;
    else return String(raw);
  }
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(num % 1_000_000 === 0 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (num >= 1_000) return (num / 1_000).toFixed(num % 1_000 === 0 ? 0 : 1).replace(/\.0$/, "") + "k";
  return String(num);
};

let bad = 0;
const ok = (name, got, want) => {
  const good = got === want;
  console.log(`  ${good ? '✅' : '✗ '} ${name} → ${JSON.stringify(got)}`);
  if (!good) { bad++; console.log(`      wanted ${JSON.stringify(want)}`); }
};

ok('a date as the teacher typed it', shown('17/07/2025 17:45'), '17/07/2025 17:45');
ok('a day-first date with no time', shown('3 de marzo de 2026'), '3 de marzo de 2026');
ok('a machine timestamp is formatted', shown('2026-03-11T10:45:00Z').includes('2026'), true);
ok('a Date object is formatted', shown(new Date('2026-03-11T10:45:00Z')).includes('2026'), true);
ok('nothing stays nothing', shown(''), '');

ok('plain count', formatLikes(125), '125');
ok('the room’s own shorthand', formatLikes('4.8k'), '4.8k');
ok('a big number is shortened', formatLikes(1200000), '1.2M');
ok('"500+" is left alone', formatLikes('500+'), '500+');
ok('a word is left alone', formatLikes('many'), 'many');
ok('empty means none', formatLikes(''), '0');

if (bad) {
  console.error(`\n✗ ${bad} case(s) where the room would rewrite a teacher's words.`);
  process.exit(1);
}
console.log("\n✅ dates and like counts reach the player as the teacher wrote them.");
