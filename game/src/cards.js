// Card catalogue for Ember Ledger. Every card is a plain record the combat
// engine reads: cost, kind, rarity, art glyph and a list of effects.
// Effect verbs: damage, damageAll, block, draw, energy, ember (burning stacks
// that tick at the enemy's turn), vulnerable, weak, strength, heal, gold,
// exhaustSelf is implied by `exhaust: true`.

export const CARDS = {
  // --- starting deck ---
  strike:      { name: "Ledger Strike", cost: 1, kind: "attack", rarity: "starter", art: "⚔", text: "Deal 6 damage.", effects: [["damage", 6]] },
  guard:       { name: "Wax Guard", cost: 1, kind: "skill", rarity: "starter", art: "🛡", text: "Gain 5 Block.", effects: [["block", 5]] },
  spark:       { name: "Loose Spark", cost: 0, kind: "attack", rarity: "starter", art: "✦", text: "Deal 3 damage. Apply 1 Ember.", effects: [["damage", 3], ["ember", 1]] },
  tally:       { name: "Tally Up", cost: 1, kind: "skill", rarity: "starter", art: "☰", text: "Gain 4 Block. Draw 1 card.", effects: [["block", 4], ["draw", 1]] },

  // --- common rewards ---
  cleave:      { name: "Paper Cleave", cost: 1, kind: "attack", rarity: "common", art: "🪓", text: "Deal 4 damage to ALL enemies.", effects: [["damageAll", 4]] },
  shove:       { name: "Shove Aside", cost: 1, kind: "attack", rarity: "common", art: "➤", text: "Deal 5 damage. Apply 1 Weak.", effects: [["damage", 5], ["weak", 1]] },
  inkwell:     { name: "Inkwell", cost: 1, kind: "skill", rarity: "common", art: "🖋", text: "Draw 2 cards.", effects: [["draw", 2]] },
  brace:       { name: "Brace the Door", cost: 2, kind: "skill", rarity: "common", art: "▦", text: "Gain 11 Block.", effects: [["block", 11]] },
  kindling:    { name: "Kindling", cost: 1, kind: "skill", rarity: "common", art: "♨", text: "Apply 3 Ember.", effects: [["ember", 3]] },
  quickstep:   { name: "Quickstep", cost: 0, kind: "skill", rarity: "common", art: "»", text: "Gain 3 Block. Draw 1 card.", effects: [["block", 3], ["draw", 1]] },
  audit:       { name: "Cold Audit", cost: 1, kind: "skill", rarity: "common", art: "◎", text: "Apply 2 Vulnerable.", effects: [["vulnerable", 2]] },
  pickpocket:  { name: "Pickpocket", cost: 1, kind: "attack", rarity: "common", art: "◐", text: "Deal 4 damage. Gain 6 gold.", effects: [["damage", 4], ["gold", 6]] },

  // --- uncommon ---
  bonfire:     { name: "Bonfire Page", cost: 2, kind: "attack", rarity: "uncommon", art: "🔥", text: "Deal 8 damage to ALL enemies. Apply 1 Ember to each.", effects: [["damageAll", 8], ["emberAll", 1]] },
  stoke:       { name: "Stoke the Stove", cost: 1, kind: "power", rarity: "uncommon", art: "♜", text: "Gain 1 Strength.", effects: [["strength", 1]] },
  secondwind:  { name: "Second Wind", cost: 1, kind: "skill", rarity: "uncommon", art: "❧", text: "Heal 4. Gain 4 Block.", effects: [["heal", 4], ["block", 4]] },
  flurry:      { name: "Flurry of Stamps", cost: 2, kind: "attack", rarity: "uncommon", art: "✉", text: "Deal 4 damage 3 times.", effects: [["damage", 4], ["damage", 4], ["damage", 4]] },
  overdraft:   { name: "Overdraft", cost: 0, kind: "skill", rarity: "uncommon", art: "¤", text: "Gain 2 Energy. Exhaust.", effects: [["energy", 2]], exhaust: true },
  glassknife:  { name: "Glass Knife", cost: 1, kind: "attack", rarity: "uncommon", art: "†", text: "Deal 11 damage. Exhaust.", effects: [["damage", 11]], exhaust: true },
  readroom:    { name: "Read the Room", cost: 1, kind: "skill", rarity: "uncommon", art: "☾", text: "Gain 6 Block. Apply 1 Weak to ALL enemies.", effects: [["block", 6], ["weakAll", 1]] },
  interest:    { name: "Compound Interest", cost: 2, kind: "attack", rarity: "uncommon", art: "%", text: "Deal damage equal to your gold, up to 18.", effects: [["damageGold", 18]] },

  // --- rare ---
  inferno:     { name: "Inferno Clause", cost: 3, kind: "attack", rarity: "rare", art: "☀", text: "Deal 16 damage to ALL enemies.", effects: [["damageAll", 16]] },
  phoenix:     { name: "Phoenix Margin", cost: 2, kind: "skill", rarity: "rare", art: "🪶", text: "Heal 9. Draw 2 cards. Exhaust.", effects: [["heal", 9], ["draw", 2]], exhaust: true },
  execution:   { name: "Final Entry", cost: 2, kind: "attack", rarity: "rare", art: "⚖", text: "Deal 10 damage. If the enemy has Ember, deal 10 more.", effects: [["damage", 10], ["damageIfEmber", 10]] },
  vault:       { name: "The Vault", cost: 2, kind: "skill", rarity: "rare", art: "⚿", text: "Gain 8 Block and 1 Energy next turn.", effects: [["block", 8], ["energyNext", 1]] },
  wildfire:    { name: "Wildfire", cost: 1, kind: "power", rarity: "rare", art: "♞", text: "Your Ember ticks deal +2 damage.", effects: [["emberBoost", 2]] },

  // --- second printing: chain-friendly pages ---
  redpen:      { name: "Red Pen", cost: 1, kind: "attack", rarity: "common", art: "✎", text: "Deal 5 damage. Apply 1 Vulnerable.", effects: [["damage", 5], ["vulnerable", 1]] },
  marginnote:  { name: "Margin Note", cost: 0, kind: "skill", rarity: "common", art: "✐", text: "Draw 1 card. Gain 3 gold.", effects: [["draw", 1], ["gold", 3]] },
  ashveil:     { name: "Ash Veil", cost: 1, kind: "skill", rarity: "uncommon", art: "☁", text: "Gain 7 Block. Apply 1 Weak to ALL enemies.", effects: [["block", 7], ["weakAll", 1]] },
  bellows:     { name: "Bellows", cost: 1, kind: "skill", rarity: "uncommon", art: "♨", text: "Apply 2 Ember to ALL enemies.", effects: [["emberAll", 2]] },
  waxseal:     { name: "Wax Seal", cost: 1, kind: "power", rarity: "uncommon", art: "⬢", text: "Gain 1 Strength and 5 Block.", effects: [["strength", 1], ["block", 5]] },
  ledgerstorm: { name: "Ledger Storm", cost: 2, kind: "attack", rarity: "rare", art: "ϟ", text: "Deal 7 damage to ALL enemies. Draw 2 cards.", effects: [["damageAll", 7], ["draw", 2]] },
};

export const STARTER_DECK = [
  "strike", "strike", "strike", "strike",
  "guard", "guard", "guard", "guard",
  "spark", "tally",
];

export function cardDef(id) { return CARDS[id]; }

// Upgraded copies carry a "+" suffix on the instance, not a new catalogue id.
export function upgradedText(card) {
  const def = CARDS[card.id];
  if (!card.up) return def.text;
  return def.text.replace(/\d+/g, (n) => String(Number(n) + Math.max(1, Math.round(Number(n) / 3))));
}

export function upgradedEffects(card) {
  const def = CARDS[card.id];
  if (!card.up) return def.effects;
  return def.effects.map(([verb, n]) => [verb, n + Math.max(1, Math.round(n / 3))]);
}

export function rewardPool(floor) {
  const ids = Object.keys(CARDS).filter((id) => CARDS[id].rarity !== "starter");
  return ids.filter((id) => {
    const r = CARDS[id].rarity;
    if (r === "rare") return floor >= 3;
    return true;
  });
}

export const RELICS = {
  brasskey:  { name: "Brass Key", art: "🗝", text: "Start each fight with 4 Block." },
  teacup:    { name: "Chipped Teacup", art: "🍵", text: "Heal 2 after every fight." },
  coalheart: { name: "Coal Heart", art: "♥", text: "Your first attack each fight applies 2 Ember." },
  spectacles:{ name: "Reading Glasses", art: "👓", text: "Draw 1 extra card on turn 1." },
  purse:     { name: "Bottomless Purse", art: "👛", text: "Gain 25% more gold." },
  anvil:     { name: "Pocket Anvil", art: "⚒", text: "Start each fight with 1 Strength." },
  candle:    { name: "Stubborn Candle", art: "🕯", text: "Once per run, survive a killing blow at 1 HP." },
  mapcase:   { name: "Map Case", art: "🗺", text: "Rest sites also let you upgrade a card." },
  bookmark:  { name: "Iron Bookmark", art: "🔖", text: "Start each fight with 1 extra Energy." },
  hourglass: { name: "Ashen Hourglass", art: "⏳", text: "Balancing the books also heals 2 HP." },
};
