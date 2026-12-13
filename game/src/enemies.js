// Enemy roster. Each enemy cycles a pattern of moves; the next move is shown
// as its intent so the player can plan around it.
// Move verbs: attack n, attackTimes [n, times], block n, buff n (strength),
// weak n, vulnerable n, emberSelf is never used; `summon` names a minion id.

export const ENEMIES = {
  moth: {
    name: "Ledger Moth", hp: [16, 20], hue: 42, shape: "moth",
    blurb: "Eats the margins first.",
    pattern: [["attack", 5], ["attack", 4], ["block", 6], ["attack", 7]],
  },
  clerk: {
    name: "Hollow Clerk", hp: [24, 30], hue: 210, shape: "clerk",
    blurb: "Still stamping forms nobody sent.",
    pattern: [["attack", 6], ["weak", 1], ["attack", 8], ["block", 8]],
  },
  hound: {
    name: "Cinder Hound", hp: [20, 26], hue: 14, shape: "hound",
    blurb: "Smells unpaid debts.",
    pattern: [["attackTimes", [3, 2]], ["attack", 7], ["buff", 1], ["attackTimes", [3, 3]]],
  },
  widow: {
    name: "Ink Widow", hp: [28, 34], hue: 275, shape: "widow",
    blurb: "Her veil is a page of names.",
    pattern: [["vulnerable", 1], ["attack", 9], ["attack", 6], ["block", 10]],
  },
  golem: {
    name: "Filing Golem", hp: [42, 50], hue: 150, shape: "golem",
    blurb: "Four drawers, all of them locked.",
    pattern: [["block", 12], ["attack", 11], ["attack", 8], ["buff", 2]],
  },
  arsonist: {
    name: "The Arsonist", hp: [34, 40], hue: 28, shape: "arsonist",
    blurb: "Believes every archive should glow.",
    pattern: [["attack", 8], ["attackTimes", [4, 2]], ["weak", 1], ["attack", 12]],
  },
  auditor: {
    name: "Chief Auditor", hp: [52, 60], hue: 190, shape: "auditor",
    blurb: "Has read your whole run. Twice.",
    pattern: [["vulnerable", 2], ["attack", 12], ["block", 14], ["attackTimes", [5, 3]], ["buff", 1]],
  },
  bell: {
    name: "Bell Warden", hp: [36, 44], hue: 46, shape: "bell",
    blurb: "Rings once for every late payment.",
    pattern: [["attack", 9], ["block", 10], ["attackTimes", [4, 2]], ["buff", 1]],
  },
  serpent: {
    name: "Paper Serpent", hp: [26, 32], hue: 120, shape: "serpent",
    blurb: "A thousand receipts, folded into hunger.",
    pattern: [["attackTimes", [3, 3]], ["weak", 1], ["attack", 10], ["block", 7]],
  },
  boss: {
    name: "The Final Balance", hp: [110, 110], hue: 355, shape: "boss",
    blurb: "Every debt, come due at once.",
    pattern: [["attack", 13], ["summon", "moth"], ["attackTimes", [6, 3]], ["block", 18], ["buff", 2], ["attack", 17]],
  },
};

export function intentLabel(move, strength = 0) {
  const [verb, n] = move;
  switch (verb) {
    case "attack": return { icon: "⚔", text: `Attacks for ${n + strength}` };
    case "attackTimes": return { icon: "⚔", text: `Attacks ${n[0] + strength}×${n[1]}` };
    case "block": return { icon: "🛡", text: `Gains ${n} Block` };
    case "buff": return { icon: "⬆", text: `Gains ${n} Strength` };
    case "weak": return { icon: "☁", text: "Applies Weak" };
    case "vulnerable": return { icon: "◎", text: "Applies Vulnerable" };
    case "summon": return { icon: "✚", text: "Summons a Ledger Moth" };
    default: return { icon: "?", text: "Unknown" };
  }
}

// Which enemies can appear on a given floor (1-based). Elites pull from the
// harder end of the same list.
export function encounterFor(floor, elite, rng) {
  const early = ["moth", "clerk", "hound"];
  const mid = ["clerk", "hound", "widow", "arsonist", "serpent"];
  const late = ["widow", "golem", "arsonist", "auditor", "bell", "serpent"];
  const pool = floor <= 3 ? early : floor <= 6 ? mid : late;
  const pick = () => pool[Math.floor(rng() * pool.length)];
  if (elite) return floor >= 6 ? ["auditor", pick()] : ["golem", pick()];
  const count = floor === 1 ? 1 : rng() < 0.45 ? 2 : rng() < 0.2 ? 3 : 1;
  const group = [];
  for (let i = 0; i < count; i++) group.push(pick());
  return group;
}
