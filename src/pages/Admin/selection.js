/**
 * Which accounts this room puts in front of the player, and whether the set it
 * saved earlier can be used again.
 *
 * Pulled out of Admin.jsx so it can be tested on its own: the rule that failed
 * in a classroom was a single comparison inside an effect, where nothing could
 * see it. A room that showed any number of accounts other than five re-drew
 * the list on every visit, and the answers given for the accounts that fell
 * out went with them.
 */

/** How many accounts the room asks for. */
export const wantedCount = (bots, humans) => Number(bots ?? 0) + Number(humans ?? 0);

/**
 * The saved selection, or null when it cannot stand.
 *
 * It stands when every saved username is still an account in this room, and
 * there are as many of them as the room asks for — not as many as the room
 * once asked for, and not five because five was once the only answer.
 */
export function restoreSelection(savedUsernames, allUsers, wanted) {
  if (!Array.isArray(savedUsernames) || !savedUsernames.length) return null;
  const byName = new Map((allUsers ?? []).map((u) => [u?.username, u]));
  const restored = savedUsernames.map((name) => byName.get(name)).filter(Boolean);
  if (restored.length !== savedUsernames.length) return null;
  if (wanted > 0 && restored.length !== wanted) return null;
  return restored;
}
