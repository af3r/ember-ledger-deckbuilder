// Ember Ledger — a roguelike deckbuilder about settling debts in a burning
// archive. You are the night clerk: climb ten floors of rooms, build a deck
// from the pages you salvage, and face the Final Balance at the top.
//
// Screens: title -> map -> (battle / elite / rest / shop / event) -> reward
// -> map ... -> boss -> victory. Death ends the run; R starts a fresh one.

import { CARDS, STARTER_DECK, RELICS, cardDef, upgradedText, upgradedEffects, rewardPool } from "./cards.js";
import { ENEMIES, intentLabel, encounterFor } from "./enemies.js";
import { buildMap, NODE_META, nodeById, FLOORS } from "./map.js";
import { sfx, setMuted, isMuted } from "./audio.js";

const app = document.getElementById("app");
const params = new URLSearchParams(location.search);

// ---------- seeded randomness ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(1);
const rand = (n) => Math.floor(rng() * n);
const pick = (arr) => arr[rand(arr.length)];
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- run state ----------
let uid = 1;
const S = {
  screen: "title",
  seed: 0,
  hp: 72, maxHp: 72, gold: 55,
  deck: [], relics: [],
  map: [], currentNode: null, visited: new Set(), floor: 0,
  combat: null, reward: null, shop: null, event: null,
  overlay: null, log: [], kills: 0, cardsPlayed: 0, candleUsed: false,
  message: "",
};

function newCard(id, up = false) { return { uid: uid++, id, up }; }
function hasRelic(id) { return S.relics.includes(id); }
function score() {
  return S.floor * 100 + S.kills * 25 + S.gold + S.hp * 2 + S.deck.length * 5;
}

function startRun(seed) {
  S.seed = seed;
  rng = mulberry32(seed);
  uid = 1;
  S.hp = S.maxHp = 72;
  S.gold = 55;
  S.deck = STARTER_DECK.map((id) => newCard(id));
  S.relics = [];
  S.map = buildMap(rng);
  S.currentNode = null;
  S.visited = new Set();
  S.floor = 0;
  S.combat = null; S.reward = null; S.shop = null; S.event = null;
  S.overlay = null; S.log = []; S.kills = 0; S.cardsPlayed = 0;
  S.candleUsed = false; S.message = "";
  S.screen = "map";
  render();
}

function availableNodes() {
  if (!S.currentNode) return S.map[0];
  return S.currentNode.next.map((id) => nodeById(S.map, id)).filter(Boolean);
}

function enterNode(node) {
  S.currentNode = node;
  S.visited.add(node.id);
  S.floor = node.floor;
  S.message = "";
  if (node.kind === "battle" || node.kind === "elite" || node.kind === "boss") {
    startCombat(node);
  } else if (node.kind === "rest") {
    S.screen = "rest";
    S.restDone = { healed: false, upgraded: false };
  } else if (node.kind === "shop") {
    openShop();
  } else if (node.kind === "event") {
    openEvent();
  }
  render();
}

// ---------- combat ----------
function makeEnemy(id, floor) {
  const def = ENEMIES[id];
  const scale = 1 + (floor - 1) * 0.07;
  const hp = Math.round((def.hp[0] + rand(def.hp[1] - def.hp[0] + 1)) * scale);
  return {
    uid: uid++, id, name: def.name, blurb: def.blurb, shape: def.shape, hue: def.hue,
    hp, maxHp: hp, block: 0, strength: 0, ember: 0, weak: 0, vulnerable: 0,
    pattern: def.pattern, moveIdx: rand(def.pattern.length),
  };
}

function startCombat(node) {
  const ids = node.kind === "boss" ? ["boss"] : encounterFor(node.floor, node.kind === "elite", rng);
  S.combat = {
    node, elite: node.kind === "elite", boss: node.kind === "boss",
    enemies: ids.map((id) => makeEnemy(id, node.floor)),
    drawPile: shuffle(S.deck.map((c) => ({ ...c }))),
    hand: [], discard: [], exhaust: [],
    energy: 3 + (hasRelic("bookmark") ? 1 : 0), maxEnergy: 3, energyNext: 0, chain: 0,
    block: hasRelic("brasskey") ? 4 : 0,
    strength: hasRelic("anvil") ? 1 : 0,
    weak: 0, vulnerable: 0, emberBoost: 0,
    turn: 1, selected: null, busy: false, firstAttackDone: false,
    lastHit: null, floaters: [],
  };
  drawCards(5 + (hasRelic("spectacles") ? 1 : 0));
  S.screen = "combat";
  log(node.kind === "boss" ? "The Final Balance opens its book." :
      node.kind === "elite" ? "An elite blocks the stair." : "Something shuffles in the stacks.");
}

function log(text) {
  S.log.unshift(text);
  S.log = S.log.slice(0, 7);
}

function drawCards(n) {
  const c = S.combat;
  for (let i = 0; i < n; i++) {
    if (c.hand.length >= 10) break;
    if (c.drawPile.length === 0) {
      if (c.discard.length === 0) break;
      c.drawPile = shuffle(c.discard);
      c.discard = [];
      log("Discard shuffled back into the deck.");
    }
    c.hand.push(c.drawPile.pop());
  }
}

const TARGETED = new Set(["damage", "ember", "weak", "vulnerable", "damageIfEmber"]);
function needsTarget(card) {
  return upgradedEffects(card).some(([verb]) => TARGETED.has(verb));
}

function livingEnemies() { return S.combat.enemies.filter((e) => e.hp > 0); }

function dealDamage(enemy, raw, { fromAttack = true } = {}) {
  const c = S.combat;
  let amount = raw;
  if (fromAttack) {
    amount += c.strength;
    if (c.weak > 0) amount = Math.floor(amount * 0.75);
  }
  if (enemy.vulnerable > 0) amount = Math.floor(amount * 1.5);
  amount = Math.max(0, amount);
  const blocked = Math.min(enemy.block, amount);
  enemy.block -= blocked;
  const dealt = amount - blocked;
  enemy.hp -= dealt;
  c.lastHit = enemy.uid;
  addFloater(enemy.uid, dealt > 0 ? `-${dealt}` : "Blocked", dealt > 0 ? "dmg" : "blk");
  if (enemy.hp <= 0) {
    S.kills++;
    log(`${enemy.name} is settled.`);
    sfx.hit();
  }
  return dealt;
}

function addFloater(target, text, cls) {
  const c = S.combat;
  if (!c) return;
  c.floaters.push({ id: uid++, target, text, cls });
  setTimeout(() => {
    if (S.combat) { S.combat.floaters = S.combat.floaters.filter((f) => f.text !== text || f.target !== target); render(); }
  }, 1100);
}

function playCard(card, targetUid) {
  const c = S.combat;
  const def = cardDef(card.id);
  if (c.busy || def.cost > c.energy) return;
  const target = livingEnemies().find((e) => e.uid === targetUid) || livingEnemies()[0];
  if (needsTarget(card) && !target) return;
  c.energy -= def.cost;
  c.hand = c.hand.filter((h) => h.uid !== card.uid);
  (def.exhaust ? c.exhaust : c.discard).push(card);
  c.selected = null;
  S.cardsPlayed++;
  sfx.play();
  if (def.kind === "attack" && !c.firstAttackDone) {
    c.firstAttackDone = true;
    if (hasRelic("coalheart") && target) target.ember += 2;
  }
  for (const [verb, n] of upgradedEffects(card)) {
    switch (verb) {
      case "damage": if (target && target.hp > 0) dealDamage(target, n); break;
      case "damageIfEmber": if (target && target.ember > 0) dealDamage(target, n); break;
      case "damageGold": if (target) dealDamage(target, Math.min(n, S.gold), { fromAttack: false }); break;
      case "damageAll": for (const e of livingEnemies()) dealDamage(e, n); break;
      case "ember": if (target) { target.ember += n; addFloater(target.uid, `♨ ${n}`, "ember"); } break;
      case "emberAll": for (const e of livingEnemies()) e.ember += n; break;
      case "weak": if (target) target.weak += n; break;
      case "weakAll": for (const e of livingEnemies()) e.weak += n; break;
      case "vulnerable": if (target) target.vulnerable += n; break;
      case "block": c.block += n; addFloater("player", `🛡 ${n}`, "blk"); sfx.block(); break;
      case "draw": drawCards(n); sfx.draw(); break;
      case "energy": c.energy += n; break;
      case "energyNext": c.energyNext += n; break;
      case "strength": c.strength += n; log(`Strength up. Now ${c.strength}.`); break;
      case "emberBoost": c.emberBoost += n; log("Ember burns hotter."); break;
      case "heal": heal(n); break;
      case "gold": gainGold(n); break;
    }
  }
  log(`Played ${def.name}${card.up ? "+" : ""}.`);
  // Balanced Books: every third card in a turn pays for itself — the
  // clerk's rhythm rewards sequencing cheap pages into a finisher.
  c.chain++;
  if (c.chain % 3 === 0 && livingEnemies().length > 0) {
    c.energy += 1;
    drawCards(1);
    if (hasRelic("hourglass")) heal(2);
    addFloater("player", "⚖ Balanced!", "heal");
    log("Balanced books! +1 Energy, draw 1.");
    sfx.coin();
  }
  render();
  checkCombatEnd();
}

function heal(n) {
  S.hp = Math.min(S.maxHp, S.hp + n);
  addFloater("player", `+${n} HP`, "heal");
}
function gainGold(n) {
  const total = hasRelic("purse") ? Math.round(n * 1.25) : n;
  S.gold += total;
  sfx.coin();
}

function hurtPlayer(raw, source) {
  const c = S.combat;
  let amount = raw;
  if (source && source.weak > 0) amount = Math.floor(amount * 0.75);
  if (c.vulnerable > 0) amount = Math.floor(amount * 1.5);
  const blocked = Math.min(c.block, amount);
  c.block -= blocked;
  const dealt = amount - blocked;
  S.hp -= dealt;
  addFloater("player", dealt > 0 ? `-${dealt}` : "Blocked", dealt > 0 ? "dmg" : "blk");
  if (dealt > 0) sfx.hurt(); else sfx.block();
  if (S.hp <= 0 && hasRelic("candle") && !S.candleUsed) {
    S.candleUsed = true;
    S.hp = 1;
    log("The Stubborn Candle refuses to go out. You stand at 1 HP.");
  }
  return dealt;
}

function endTurn() {
  const c = S.combat;
  if (c.busy) return;
  c.busy = true;
  c.selected = null;
  c.discard.push(...c.hand);
  c.hand = [];
  render();
  // Enemies act one at a time so intents read clearly.
  const queue = livingEnemies();
  let delay = 350;
  for (const enemy of queue) {
    setTimeout(() => enemyTurn(enemy), delay);
    delay += 650;
  }
  setTimeout(() => {
    if (S.hp <= 0) return gameOver();
    if (livingEnemies().length === 0) return checkCombatEnd();
    c.turn++;
    c.chain = 0;
    c.block = 0;
    c.energy = c.maxEnergy + c.energyNext;
    c.energyNext = 0;
    if (c.weak > 0) c.weak--;
    if (c.vulnerable > 0) c.vulnerable--;
    drawCards(5);
    c.busy = false;
    sfx.turn();
    log(`Turn ${c.turn}. Your move.`);
    render();
  }, delay + 150);
}

function enemyTurn(enemy) {
  const c = S.combat;
  if (!c || enemy.hp <= 0 || S.hp <= 0) return;
  if (enemy.ember > 0) {
    const tick = enemy.ember + c.emberBoost;
    enemy.ember = Math.max(0, enemy.ember - 1);
    const blocked = Math.min(enemy.block, tick);
    enemy.block -= blocked;
    enemy.hp -= tick - blocked;
    addFloater(enemy.uid, `♨ -${tick - blocked}`, "ember");
    log(`${enemy.name} smoulders for ${tick - blocked}.`);
    if (enemy.hp <= 0) { S.kills++; log(`${enemy.name} burns down to ash.`); render(); return; }
  }
  const [verb, n] = enemy.pattern[enemy.moveIdx % enemy.pattern.length];
  enemy.moveIdx++;
  switch (verb) {
    case "attack": hurtPlayer(n + enemy.strength, enemy); log(`${enemy.name} hits you.`); break;
    case "attackTimes":
      for (let i = 0; i < n[1]; i++) hurtPlayer(n[0] + enemy.strength, enemy);
      log(`${enemy.name} strikes ${n[1]} times.`);
      break;
    case "block": enemy.block += n; addFloater(enemy.uid, `🛡 ${n}`, "blk"); break;
    case "buff": enemy.strength += n; log(`${enemy.name} grows stronger.`); break;
    case "weak": c.weak += n; log("You feel Weak — attacks deal 25% less."); break;
    case "vulnerable": c.vulnerable += n; log("You are Vulnerable — take 50% more damage."); break;
    case "summon":
      if (livingEnemies().length < 3) {
        c.enemies.push(makeEnemy(n, S.floor));
        log(`${enemy.name} calls a Ledger Moth from the stacks.`);
      }
      break;
  }
  if (enemy.weak > 0) enemy.weak--;
  if (enemy.vulnerable > 0) enemy.vulnerable--;
  render();
}

function checkCombatEnd() {
  const c = S.combat;
  if (!c || livingEnemies().length > 0) return;
  if (hasRelic("teacup")) heal(2);
  if (c.boss) {
    S.screen = "victory";
    sfx.win();
    render();
    return;
  }
  const gold = (c.elite ? 35 : 16) + rand(12);
  gainGold(gold);
  const choices = [];
  const pool = rewardPool(S.floor);
  while (choices.length < 3) {
    const roll = rng();
    const rarity = roll < 0.08 + S.floor * 0.01 ? "rare" : roll < 0.42 ? "uncommon" : "common";
    const options = pool.filter((id) => CARDS[id].rarity === rarity && !choices.includes(id));
    if (options.length) choices.push(pick(options));
  }
  let relic = null;
  const unowned = Object.keys(RELICS).filter((id) => !S.relics.includes(id));
  if ((c.elite || rng() < 0.18) && unowned.length) relic = pick(unowned);
  S.reward = { gold, choices, relic, elite: c.elite };
  S.combat = null;
  S.screen = "reward";
  sfx.win();
  render();
}

function gameOver() {
  S.screen = "gameover";
  sfx.lose();
  render();
}

// ---------- shop / event / rest ----------
function openShop() {
  const pool = rewardPool(S.floor);
  const stock = shuffle([...pool]).slice(0, 4).map((id) => ({
    id, price: CARDS[id].rarity === "rare" ? 95 : CARDS[id].rarity === "uncommon" ? 62 : 42,
  }));
  const unowned = Object.keys(RELICS).filter((id) => !S.relics.includes(id));
  S.shop = { stock, relic: unowned.length ? pick(unowned) : null, relicPrice: 110, removePrice: 55, removed: false };
  S.screen = "shop";
}

const EVENTS = [
  {
    title: "A Desk With No Chair",
    body: "Someone has left a warm cup of tea and an unsigned page. The page, read backwards, is a shopping list. Read forwards, it is your name.",
    choices: [
      { label: "Drink the tea (+10 HP)", apply: () => heal(10) },
      { label: "Sign the page (gain a rare card, lose 6 HP)", apply: () => { S.hp -= 6; S.deck.push(newCard(pick(rewardPool(9).filter((id) => CARDS[id].rarity === "rare")))); } },
      { label: "Leave it all alone", apply: () => {} },
    ],
  },
  {
    title: "The Margin Market",
    body: "A moth in a waistcoat sells single words. 'Ember' is going cheap. 'Mercy' is not in stock and never will be.",
    choices: [
      { label: "Buy 'Ember' for 30 gold (add Wildfire)", apply: () => { if (S.gold >= 30) { S.gold -= 30; S.deck.push(newCard("wildfire")); } } },
      { label: "Sell a memory (+45 gold, lose 5 max HP)", apply: () => { S.maxHp -= 5; S.hp = Math.min(S.hp, S.maxHp); gainGold(45); } },
      { label: "Browse and leave", apply: () => {} },
    ],
  },
  {
    title: "Stairwell Shrine",
    body: "Candles, a brass bowl, and a note in careful handwriting: 'For whoever is climbing. It gets warmer. That is not a metaphor.'",
    choices: [
      { label: "Leave 20 gold (gain a relic)", apply: () => {
        if (S.gold >= 20) { S.gold -= 20; const u = Object.keys(RELICS).filter((id) => !S.relics.includes(id)); if (u.length) S.relics.push(pick(u)); }
      } },
      { label: "Rest a moment (+7 HP)", apply: () => heal(7) },
      { label: "Keep climbing", apply: () => {} },
    ],
  },
  {
    title: "The Bell That Owes",
    body: "A great brass bell hangs over a stair that should not exist. Its rope is a column of figures, and somewhere in the column is your salary, three years late.",
    choices: [
      { label: "Ring it once (+60 gold, lose 8 HP)", apply: () => { S.hp -= 8; gainGold(60); } },
      { label: "Muffle it with a page (add Bellows, heal 5)", apply: () => { S.deck.push(newCard("bellows")); heal(5); } },
      { label: "Let it keep its secret", apply: () => {} },
    ],
  },
  {
    title: "A Serpent of Receipts",
    body: "It uncoils from a drawer, every scale a receipt, every receipt stamped PAID. It looks at your deck the way weather looks at a roof.",
    choices: [
      { label: "Feed it a page (remove a card, +8 max HP)", apply: () => {
        if (S.deck.length > 5) S.deck.splice(rand(S.deck.length), 1);
        S.maxHp += 8; S.hp += 8;
      } },
      { label: "Read its scales (add Ledger Storm)", apply: () => S.deck.push(newCard("ledgerstorm")) },
      { label: "Back away slowly", apply: () => {} },
    ],
  },
];

function openEvent() {
  S.event = { ...pick(EVENTS), done: false };
  S.screen = "event";
}

// ---------- rendering ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

function topBar() {
  return `<header class="topbar">
    <div class="brand">🔥 Ember Ledger</div>
    <div class="stat" title="Health">♥ ${S.hp}/${S.maxHp}</div>
    <div class="stat" title="Gold">¤ ${S.gold}</div>
    <div class="stat" title="Floor">Floor ${Math.max(S.floor, 1)}/${FLOORS}</div>
    <div class="stat" title="Deck size">🂠 ${S.deck.length} cards</div>
    <div class="relics">${S.relics.map((id) => `<span class="relic" title="${esc(RELICS[id].name)} — ${esc(RELICS[id].text)}">${RELICS[id].art}</span>`).join("")}</div>
    <div class="spacer"></div>
    <button class="ghost" data-action="deck">Deck (D)</button>
    <button class="ghost" data-action="mute">${isMuted() ? "🔇 Sound off" : "🔊 Sound on"}</button>
    <button class="ghost" data-action="restart">Restart (R)</button>
  </header>`;
}

function cardHtml(card, { action = "card", extra = "", disabled = false } = {}) {
  const def = cardDef(card.id);
  return `<button class="card rarity-${def.rarity} kind-${def.kind} ${extra}" data-action="${action}" data-uid="${card.uid}" data-id="${card.id}" ${disabled ? "disabled" : ""}>
    <span class="cost">${def.cost}</span>
    <span class="card-name">${esc(def.name)}${card.up ? "+" : ""}</span>
    <span class="card-art">${def.art}</span>
    <span class="card-kind">${def.kind}${def.exhaust ? " · exhaust" : ""}</span>
    <span class="card-text">${esc(upgradedText(card))}</span>
  </button>`;
}

function enemyArt(enemy) {
  const h = enemy.hue, sh = enemy.shape;
  const dark = `hsl(${h} 45% 24%)`, mid = `hsl(${h} 48% 36%)`, lite = `hsl(${h} 55% 52%)`;
  const eyes = sh === "boss" ? 3 : 2;
  let eyeSvg = "";
  for (let i = 0; i < eyes; i++) {
    const x = 60 + (i - (eyes - 1) / 2) * 24;
    eyeSvg += `<circle cx="${x}" cy="52" r="6.5" fill="#ffd98a"/><circle cx="${x}" cy="52" r="2.8" fill="#1a0f0a"/><circle cx="${x + 2}" cy="49" r="1.4" fill="#fff7e0"/>`;
  }
  // Each resident of the archive gets its own silhouette and props, drawn
  // as layered SVG so the bestiary reads at a glance across the table.
  const behind = {
    moth: `<ellipse cx="26" cy="58" rx="24" ry="38" fill="${dark}" transform="rotate(-26 26 58)"/><ellipse cx="94" cy="58" rx="24" ry="38" fill="${dark}" transform="rotate(26 94 58)"/><circle cx="24" cy="46" r="7" fill="none" stroke="${lite}" stroke-width="3"/><circle cx="96" cy="46" r="7" fill="none" stroke="${lite}" stroke-width="3"/><path d="M52 22 Q40 4 28 6 M68 22 Q80 4 92 6" stroke="${lite}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    widow: `<path d="M34 40 L8 22 M32 62 L4 58 M34 84 L10 100 M86 40 L112 22 M88 62 L116 58 M86 84 L110 100" stroke="${dark}" stroke-width="5" stroke-linecap="round"/><path d="M38 18 Q60 2 82 18 L88 66 Q60 50 32 66 Z" fill="hsl(${h} 40% 16%)" opacity="0.85"/>`,
    hound: `<path d="M38 30 L26 4 L52 18 Z" fill="${dark}"/><path d="M82 30 L94 4 L68 18 Z" fill="${dark}"/><path d="M14 96 Q2 78 12 62" stroke="${mid}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    boss: `<path d="M36 26 L22 2 L50 16 Z" fill="${dark}"/><path d="M84 26 L98 2 L70 16 Z" fill="${dark}"/><path d="M10 34 H110 M18 34 L8 58 H28 Z M102 34 L92 58 H112 Z" stroke="#c9a24d" stroke-width="3.5" fill="rgba(201,162,77,.25)"/>`,
    serpent: `<path d="M16 104 Q60 84 104 104 Q96 118 60 116 Q24 118 16 104Z" fill="${dark}"/><path d="M28 96 Q60 78 92 96" stroke="${lite}" stroke-width="3" fill="none" stroke-dasharray="5 5"/>`,
    bell: `<rect x="52" y="0" width="16" height="14" rx="4" fill="${dark}"/><path d="M60 12 Q92 22 90 62 L98 92 H22 L30 62 Q28 22 60 12Z" fill="${mid}"/><path d="M22 92 H98" stroke="#c9a24d" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="104" r="8" fill="#c9a24d"/>`,
  }[sh] || "";
  const front = {
    clerk: `<path d="M54 78 L60 92 L66 78 L62 70 H58Z" fill="#7a2436"/><rect x="76" y="76" width="26" height="16" rx="2" fill="#f3e5c8" transform="rotate(10 89 84)"/><text x="89" y="88" font-size="9" text-anchor="middle" fill="#b8322c" font-weight="bold" transform="rotate(10 89 84)">LATE</text>`,
    auditor: `<circle cx="48" cy="52" r="12" fill="none" stroke="#e8dcc0" stroke-width="3"/><circle cx="72" cy="52" r="12" fill="none" stroke="#e8dcc0" stroke-width="3"/><path d="M60 52 H60" stroke="#e8dcc0" stroke-width="3"/><rect x="38" y="84" width="44" height="26" rx="3" fill="#243b4a"/><path d="M60 84 V110" stroke="#c9a24d" stroke-width="3"/>`,
    golem: `<rect x="34" y="66" width="52" height="14" rx="2" fill="${dark}"/><rect x="34" y="84" width="52" height="14" rx="2" fill="${dark}"/><circle cx="60" cy="73" r="3.5" fill="#c9a24d"/><circle cx="60" cy="91" r="3.5" fill="#c9a24d"/>`,
    arsonist: `<path d="M44 24 Q38 4 52 12 Q50 0 62 10 Q72 -2 74 14 Q86 8 78 26 Q60 34 44 24Z" fill="#ff8a3c"/><path d="M88 84 L104 66" stroke="#c9a24d" stroke-width="4" stroke-linecap="round"/><circle cx="106" cy="63" r="6" fill="#ffc46b"/>`,
    hound: `<ellipse cx="60" cy="72" rx="17" ry="12" fill="${lite}"/><circle cx="60" cy="66" r="5" fill="#1a0f0a"/><path d="M48 80 L52 88 L56 80 M64 80 L68 88 L72 80" fill="#fff7e0"/>`,
    moth: `<path d="M44 84 Q60 94 76 84" stroke="${lite}" stroke-width="3" fill="none" stroke-dasharray="4 4"/>`,
    widow: `<circle cx="60" cy="84" r="5" fill="#d64545"/><path d="M60 74 V94 M50 84 H70" stroke="#d64545" stroke-width="3"/>`,
    serpent: `<path d="M60 76 L60 90 M60 90 L52 98 M60 90 L68 98" stroke="#d64545" stroke-width="3.5" stroke-linecap="round"/>`,
    boss: `<path d="M40 84 H80" stroke="#c9a24d" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="96" r="6" fill="none" stroke="#c9a24d" stroke-width="3"/>`,
  }[sh] || "";
  const hat = sh === "clerk" || sh === "auditor"
    ? `<rect x="40" y="6" width="40" height="20" rx="3" fill="${dark}"/><rect x="32" y="24" width="56" height="6" rx="3" fill="hsl(${h} 40% 16%)"/>` : "";
  const body = sh === "bell" ? "" :
    `<path d="M60 18 C86 18 98 44 96 72 C94 100 80 116 60 116 C40 116 26 100 24 72 C22 44 34 18 60 18Z" fill="${mid}"/>
     <path d="M60 28 C78 28 88 48 87 70 C86 92 74 106 60 106 C46 106 34 92 33 70 C32 48 42 28 60 28Z" fill="${lite}" opacity="0.55"/>`;
  const mouth = sh === "hound" || sh === "bell" ? "" :
    `<path d="M46 76 Q60 ${sh === "boss" ? 68 : 84} 74 76" stroke="#1a0f0a" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  return `<svg class="enemy-art" viewBox="0 0 120 122" aria-hidden="true">
    <ellipse cx="60" cy="116" rx="38" ry="6" fill="rgba(0,0,0,.5)"/>
    ${behind}${body}${hat}${eyeSvg}${mouth}${front}
  </svg>`;
}

function playerArt() {
  return `<svg class="player-svg" viewBox="0 0 120 122" aria-hidden="true">
    <ellipse cx="60" cy="116" rx="36" ry="6" fill="rgba(0,0,0,.5)"/>
    <path d="M60 30 C82 30 92 52 90 78 C88 102 76 116 60 116 C44 116 32 102 30 78 C28 52 38 30 60 30Z" fill="#2e4a52"/>
    <path d="M60 40 C74 40 82 56 81 76 C80 94 71 106 60 106 C49 106 40 94 39 76 C38 56 46 40 60 40Z" fill="#3d6470"/>
    <rect x="42" y="14" width="36" height="18" rx="3" fill="#1d3238"/><rect x="34" y="30" width="52" height="6" rx="3" fill="#14242a"/>
    <circle cx="49" cy="60" r="5.5" fill="#ffd98a"/><circle cx="71" cy="60" r="5.5" fill="#ffd98a"/>
    <circle cx="49" cy="60" r="2.4" fill="#1a0f0a"/><circle cx="71" cy="60" r="2.4" fill="#1a0f0a"/>
    <path d="M50 78 Q60 84 70 78" stroke="#1a0f0a" stroke-width="3" fill="none" stroke-linecap="round"/>
    <rect x="88" y="66" width="7" height="26" rx="2" fill="#f3e5c8"/>
    <path d="M91.5 48 Q99 58 91.5 66 Q84 58 91.5 48Z" fill="#ffab5e"/>
    <circle cx="91.5" cy="58" r="13" fill="rgba(255,171,94,.22)"/>
    <path d="M46 92 L60 104 L74 92 L68 86 H52Z" fill="#7a2436"/>
  </svg>`;
}

function statusChips(e) {
  const chips = [];
  if (e.block > 0) chips.push(`<span class="chip block">🛡 ${e.block}</span>`);
  if (e.ember > 0) chips.push(`<span class="chip ember">♨ Ember ${e.ember}</span>`);
  if (e.strength > 0) chips.push(`<span class="chip str">⬆ Str ${e.strength}</span>`);
  if (e.weak > 0) chips.push(`<span class="chip weak">☁ Weak ${e.weak}</span>`);
  if (e.vulnerable > 0) chips.push(`<span class="chip vuln">◎ Vuln ${e.vulnerable}</span>`);
  return chips.join("");
}

function miniMap() {
  const avail = new Set(availableNodes().map((n) => n.id));
  let html = `<div class="minimap"><div class="minimap-title">Archive map</div>`;
  for (let f = FLOORS; f >= 1; f--) {
    html += `<div class="map-row">`;
    for (const node of S.map[f - 1]) {
      const cls = S.currentNode && node.id === S.currentNode.id ? "current"
        : S.visited.has(node.id) ? "visited" : avail.has(node.id) ? "avail" : "";
      html += `<span class="map-dot ${cls}" title="Floor ${node.floor}: ${NODE_META[node.kind].label}">${NODE_META[node.kind].icon}</span>`;
    }
    html += `</div>`;
  }
  return html + `</div>`;
}

function renderTitle() {
  return `<main class="title-screen">
    <div class="title-flame">🔥</div>
    <h1>Ember Ledger</h1>
    <p class="tagline">The archive is burning, one floor at a time. You are the night clerk,
    and every debt in the building has come due — including yours.</p>
    <p class="howto">Climb <b>10 floors</b> of branching rooms. Draft cards after every fight,
    watch what the enemies <b>intend</b> to do, spend your <b>3 energy</b> wisely,
    and settle the Final Balance at the top. Death ends the run.</p>
    <div class="feature-row"><span>31 cards</span><span>10 enemies + boss</span><span>10 relics</span><span>Ember burn stacks</span><span>⚖ chain combos</span><span>5 events</span><span>seeded runs</span></div>
    <div class="title-cards">
      ${["strike", "kindling", "bonfire"].map((id) => cardHtml(newCard(id), { action: "none" })).join("")}
    </div>
    <button class="primary big" data-action="start">Start the climb</button>
    <p class="keys">Mouse or keys 1–9 to play cards · E ends turn · D views deck · R restarts · Works offline</p>
  </main>`;
}

function renderMap() {
  const avail = new Set(availableNodes().map((n) => n.id));
  let rows = "";
  for (let f = FLOORS; f >= 1; f--) {
    rows += `<div class="map-floor"><span class="floor-label">${f}</span>`;
    for (const node of S.map[f - 1]) {
      const meta = NODE_META[node.kind];
      const isAvail = avail.has(node.id);
      const cls = S.currentNode && node.id === S.currentNode.id ? "current"
        : S.visited.has(node.id) ? "visited" : isAvail ? "avail" : "locked";
      rows += `<button class="map-node ${cls} kind-${node.kind}" data-action="node" data-id="${node.id}" ${isAvail ? "" : "disabled"}>
        <span class="node-icon">${meta.icon}</span><span class="node-label">${meta.label}</span></button>`;
    }
    rows += `</div>`;
  }
  return `${topBar()}<main class="map-screen">
    <h2>${S.currentNode ? `Floor ${S.floor} settled. Choose the next room.` : "Choose your first room."}</h2>
    <p class="sub">⚔ battle · ♛ elite (relic) · ☕ rest · ¤ shop · ? event · ⚖ the Final Balance waits on floor 10</p>
    <div class="map-board">${rows}</div>
  </main>`;
}

function renderCombat() {
  const c = S.combat;
  const targeting = c.selected !== null;
  const enemies = c.enemies.map((e) => {
    if (e.hp <= 0) return `<div class="enemy dead">${enemyArt(e)}<div class="enemy-name">${esc(e.name)}</div><div class="settled">settled ✓</div></div>`;
    const intent = intentLabel(e.pattern[e.moveIdx % e.pattern.length], e.strength);
    const floaters = c.floaters.filter((f) => f.target === e.uid)
      .map((f) => `<span class="floater ${f.cls}">${esc(f.text)}</span>`).join("");
    return `<button class="enemy ${targeting ? "targetable" : ""} ${c.lastHit === e.uid ? "hit" : ""}" data-action="enemy" data-uid="${e.uid}">
      <span class="intent" title="Next move">${intent.icon} ${esc(intent.text)}</span>
      ${enemyArt(e)}${floaters}
      <span class="enemy-name">${esc(e.name)}</span>
      <span class="hpbar"><span class="hpfill" style="width:${Math.max(0, (e.hp / e.maxHp) * 100)}%"></span><span class="hptext">${e.hp}/${e.maxHp}</span></span>
      <span class="chips">${statusChips(e)}</span>
      <span class="blurb">${esc(e.blurb)}</span>
    </button>`;
  }).join("");
  const hand = c.hand.map((card, i) => {
    const def = cardDef(card.id);
    const afford = def.cost <= c.energy && !c.busy;
    return cardHtml(card, {
      extra: `${c.selected === card.uid ? "selected" : ""} ${afford ? "" : "unaffordable"}`,
      disabled: !afford,
    }).replace("</button>", `<span class="hotkey">${i + 1}</span></button>`);
  }).join("");
  const playerFloaters = c.floaters.filter((f) => f.target === "player")
    .map((f) => `<span class="floater ${f.cls}">${esc(f.text)}</span>`).join("");
  return `${topBar()}<main class="combat-screen">
    <div class="floor-banner"><span>Floor ${S.floor} of ${FLOORS}</span><b>${c.boss ? "⚖ The Final Balance" : c.elite ? "♛ Elite of the stacks" : "⚔ Among the burning shelves"}</b><span>Ember ticks at their turn · 3rd card balances the books</span></div>
    <section class="battlefield">
      <div class="player-panel">
        <div class="player-art">${playerArt()}</div>
        <div class="player-name">The Night Clerk</div>
        ${playerFloaters}
        <div class="hpbar big"><div class="hpfill" style="width:${(S.hp / S.maxHp) * 100}%"></div><span class="hptext">♥ ${S.hp}/${S.maxHp}</span></div>
        <div class="chips">${statusChips(c)}</div>
        <div class="energy" title="Energy">${"●".repeat(c.energy)}${"○".repeat(Math.max(0, c.maxEnergy - c.energy))}<span>${c.energy}/${c.maxEnergy} energy</span></div>
        <div class="piles">
          <span title="Draw pile">🂠 Draw ${c.drawPile.length}</span>
          <span title="Discard pile">♻ Discard ${c.discard.length}</span>
          <span title="Exhausted">✕ Exhaust ${c.exhaust.length}</span>
        </div>
        <div class="chain" title="Every 3rd card this turn: +1 Energy, draw 1">⚖ Books ${"●".repeat(c.chain % 3)}${"○".repeat(3 - (c.chain % 3))}<span>${c.chain % 3}/3 to balance</span></div>
        <div class="turn-label">Turn ${c.turn} · Floor ${S.floor}${c.elite ? " · Elite" : ""}${c.boss ? " · Boss" : ""}</div>
        <button class="primary end-turn" data-action="end-turn" ${c.busy ? "disabled" : ""}>End turn (E) ➤</button>
        ${targeting ? `<div class="target-hint">Choose a target…</div>` : ""}
      </div>
      <div class="enemies">${enemies}</div>
      <aside class="side-panel">
        ${miniMap()}
        <div class="log">${S.log.map((l) => `<div>${esc(l)}</div>`).join("")}</div>
      </aside>
    </section>
    <section class="hand">${hand || `<div class="empty-hand">No cards in hand — end the turn.</div>`}</section>
  </main>`;
}

function renderReward() {
  const r = S.reward;
  return `${topBar()}<main class="panel-screen">
    <h2>${r.elite ? "Elite settled." : "Room settled."}</h2>
    <p class="sub">You salvage <b>¤ ${r.gold} gold</b>${r.relic ? ` and find the <b>${RELICS[r.relic].art} ${esc(RELICS[r.relic].name)}</b> (${esc(RELICS[r.relic].text)})` : ""}. Add one page to your deck:</p>
    <div class="choice-row">
      ${r.choices.map((id) => cardHtml(newCard(id), { action: "reward-card" })).join("")}
    </div>
    <button class="ghost" data-action="reward-skip">Skip — keep the deck lean</button>
  </main>`;
}

function renderRest() {
  const canUpgrade = hasRelic("mapcase") || !S.restDone.healed;
  const upgradable = S.deck.filter((c) => !c.up);
  return `${topBar()}<main class="panel-screen">
    <h2>☕ A quiet landing</h2>
    <p class="sub">The fire is only metaphorical here. Mostly.</p>
    <div class="choice-row">
      <button class="choice-card" data-action="rest-heal" ${S.restDone.healed ? "disabled" : ""}>
        <span class="choice-icon">♥</span><b>Rest</b><span>Heal ${Math.round(S.maxHp * 0.3)} HP</span></button>
      <button class="choice-card" data-action="rest-upgrade" ${!canUpgrade || S.restDone.upgraded || !upgradable.length ? "disabled" : ""}>
        <span class="choice-icon">⬆</span><b>Rewrite a page</b><span>Upgrade one card${hasRelic("mapcase") ? " (Map Case: both allowed)" : ""}</span></button>
    </div>
    ${S.restPicking ? `<h3>Choose a card to upgrade</h3><div class="deck-grid">
      ${upgradable.map((c) => cardHtml(c, { action: "rest-upgrade-card" })).join("")}</div>` : ""}
    <button class="primary" data-action="to-map">Climb on ➤</button>
  </main>`;
}

function renderShop() {
  const shop = S.shop;
  return `${topBar()}<main class="panel-screen">
    <h2>¤ The Margin Market</h2>
    <p class="sub">“No refunds,” says the moth. “No exceptions. No mercy. That one's still out of stock.” You have <b>¤ ${S.gold}</b>.</p>
    <div class="choice-row">
      ${shop.stock.map((item, i) => item.sold
        ? `<div class="sold-slot">sold</div>`
        : `<div class="shop-item">${cardHtml(newCard(item.id), { action: "shop-card", disabled: S.gold < item.price }).replace('data-id=', `data-index="${i}" data-id=`)}
           <div class="price">¤ ${item.price}</div></div>`).join("")}
    </div>
    <div class="choice-row">
      ${shop.relic ? `<button class="choice-card" data-action="shop-relic" ${S.gold < shop.relicPrice ? "disabled" : ""}>
        <span class="choice-icon">${RELICS[shop.relic].art}</span><b>${esc(RELICS[shop.relic].name)}</b>
        <span>${esc(RELICS[shop.relic].text)}</span><span class="price">¤ ${shop.relicPrice}</span></button>` : ""}
      <button class="choice-card" data-action="shop-remove" ${shop.removed || S.gold < shop.removePrice ? "disabled" : ""}>
        <span class="choice-icon">✕</span><b>Tear out a page</b><span>Remove one card from your deck</span>
        <span class="price">¤ ${shop.removePrice}</span></button>
    </div>
    ${S.shopPicking ? `<h3>Choose a card to remove</h3><div class="deck-grid">
      ${S.deck.map((c) => cardHtml(c, { action: "shop-remove-card" })).join("")}</div>` : ""}
    <button class="primary" data-action="to-map">Leave the market ➤</button>
  </main>`;
}

function renderEvent() {
  const ev = S.event;
  return `${topBar()}<main class="panel-screen">
    <h2>? ${esc(ev.title)}</h2>
    <p class="event-body">${esc(ev.body)}</p>
    ${ev.done ? `<button class="primary" data-action="to-map">Climb on ➤</button>`
      : `<div class="event-choices">${ev.choices.map((choice, i) =>
          `<button class="event-choice" data-action="event-choice" data-index="${i}">${esc(choice.label)}</button>`).join("")}</div>`}
  </main>`;
}

function renderEnd(victory) {
  return `<main class="title-screen">
    <div class="title-flame">${victory ? "⚖" : "🕯"}</div>
    <h1>${victory ? "The books balance." : "The ledger closes."}</h1>
    <p class="tagline">${victory
      ? "The Final Balance stamps your page PAID IN FULL and, almost gently, lets you pass. Dawn is coming up the stairwell."
      : `You reached floor ${S.floor} before the archive collected. The moths will file what is left of you under 'miscellaneous'.`}</p>
    <div class="summary">
      <div><b>${score()}</b><span>score</span></div>
      <div><b>${S.floor}/${FLOORS}</b><span>floors</span></div>
      <div><b>${S.kills}</b><span>settled</span></div>
      <div><b>${S.deck.length}</b><span>cards drafted</span></div>
      <div><b>${S.cardsPlayed}</b><span>cards played</span></div>
      <div><b>${S.relics.length}</b><span>relics</span></div>
    </div>
    <button class="primary big" data-action="start">Climb again</button>
    <p class="keys">Seed ${S.seed} · press R for a fresh run</p>
  </main>`;
}

function renderOverlay() {
  if (S.overlay !== "deck") return "";
  const sorted = [...S.deck].sort((a, b) => cardDef(a.id).cost - cardDef(b.id).cost || cardDef(a.id).name.localeCompare(cardDef(b.id).name));
  return `<div class="overlay" data-action="close-overlay"><div class="overlay-box">
    <h2>Your deck (${S.deck.length} cards)</h2>
    <div class="deck-grid">${sorted.map((c) => cardHtml(c, { action: "none" })).join("")}</div>
    <button class="primary" data-action="close-overlay">Close (Esc)</button>
  </div></div>`;
}

function render() {
  let html = "";
  switch (S.screen) {
    case "title": html = renderTitle(); break;
    case "map": html = renderMap(); break;
    case "combat": html = renderCombat(); break;
    case "reward": html = renderReward(); break;
    case "rest": html = renderRest(); break;
    case "shop": html = renderShop(); break;
    case "event": html = renderEvent(); break;
    case "victory": html = renderEnd(true); break;
    case "gameover": html = renderEnd(false); break;
  }
  app.innerHTML = html + renderOverlay();
}

// ---------- input ----------
app.addEventListener("click", (event) => {
  const el = event.target.closest("[data-action]");
  if (!el || el.disabled) return;
  const action = el.dataset.action;
  if (action === "start") startRun(randSeed());
  else if (action === "restart") startRun(randSeed());
  else if (action === "mute") { setMuted(!isMuted()); render(); }
  else if (action === "deck") { S.overlay = "deck"; render(); }
  else if (action === "close-overlay") { S.overlay = null; render(); }
  else if (action === "node") enterNode(nodeById(S.map, el.dataset.id));
  else if (action === "to-map") { S.screen = "map"; S.restPicking = false; S.shopPicking = false; render(); }
  else if (action === "card") clickHandCard(Number(el.dataset.uid));
  else if (action === "enemy") clickEnemy(Number(el.dataset.uid));
  else if (action === "end-turn") endTurn();
  else if (action === "reward-card") {
    S.deck.push(newCard(el.dataset.id));
    if (S.reward.relic) S.relics.push(S.reward.relic);
    S.reward = null; S.screen = "map"; render();
  } else if (action === "reward-skip") {
    if (S.reward.relic) S.relics.push(S.reward.relic);
    S.reward = null; S.screen = "map"; render();
  } else if (action === "rest-heal") {
    heal(Math.round(S.maxHp * 0.3)); S.restDone.healed = true; render();
  } else if (action === "rest-upgrade") { S.restPicking = true; render(); }
  else if (action === "rest-upgrade-card") {
    const card = S.deck.find((c) => c.uid === Number(el.dataset.uid));
    if (card) card.up = true;
    S.restDone.upgraded = true; S.restPicking = false; render();
  } else if (action === "shop-card") {
    const item = S.shop.stock[Number(el.dataset.index)];
    if (item && !item.sold && S.gold >= item.price) {
      S.gold -= item.price; item.sold = true; S.deck.push(newCard(item.id)); sfx.coin(); render();
    }
  } else if (action === "shop-relic") {
    if (S.gold >= S.shop.relicPrice) {
      S.gold -= S.shop.relicPrice; S.relics.push(S.shop.relic); S.shop.relic = null; sfx.coin(); render();
    }
  } else if (action === "shop-remove") { S.shopPicking = true; render(); }
  else if (action === "shop-remove-card") {
    if (S.gold >= S.shop.removePrice) {
      S.gold -= S.shop.removePrice;
      S.deck = S.deck.filter((c) => c.uid !== Number(el.dataset.uid));
      S.shop.removed = true; S.shopPicking = false; render();
    }
  } else if (action === "event-choice") {
    S.event.choices[Number(el.dataset.index)].apply();
    S.event.done = true;
    if (S.hp <= 0) return gameOver();
    render();
  }
});

function clickHandCard(cardUid) {
  const c = S.combat;
  if (!c || c.busy) return;
  const card = c.hand.find((h) => h.uid === cardUid);
  if (!card || cardDef(card.id).cost > c.energy) return;
  if (needsTarget(card) && livingEnemies().length > 1) {
    c.selected = c.selected === cardUid ? null : cardUid;
    render();
  } else {
    playCard(card, livingEnemies()[0]?.uid);
  }
}

function clickEnemy(enemyUid) {
  const c = S.combat;
  if (!c || c.selected === null) return;
  const card = c.hand.find((h) => h.uid === c.selected);
  if (card) playCard(card, enemyUid);
}

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "escape") { S.overlay = null; if (S.combat) S.combat.selected = null; render(); return; }
  if (key === "r" && S.screen !== "title") { startRun(randSeed()); return; }
  if (key === "d" && S.screen !== "title") { S.overlay = S.overlay ? null : "deck"; render(); return; }
  if (S.screen === "title" && (key === "enter" || key === " ")) { startRun(randSeed()); return; }
  if (S.screen === "combat" && S.combat) {
    if (key === "e") endTurn();
    const n = Number(key);
    if (n >= 1 && n <= 9 && S.combat.hand[n - 1]) clickHandCard(S.combat.hand[n - 1].uid);
  }
});

function randSeed() {
  const fromUrl = Number(params.get("seed"));
  return Number.isFinite(fromUrl) && fromUrl > 0 ? fromUrl : Math.floor(Math.random() * 1e9);
}

// ---------- screenshot setups (real game states, seeded) ----------
function setupShot(kind) {
  startRun(20261213);
  if (kind === "title") { S.screen = "title"; render(); return; }
  // Walk a plausible run so map, deck and relics look lived-in.
  S.deck.push(newCard("cleave"), newCard("kindling"), newCard("stoke"), newCard("flurry", true), newCard("audit"), newCard("bonfire"));
  S.relics = ["brasskey", "coalheart", "spectacles"];
  S.gold = 87; S.hp = 54; S.kills = 9;
  S.visited = new Set(S.map.slice(0, 3).map((row) => row[0].id));
  S.currentNode = S.map[2][0];
  S.floor = 4;
  if (kind === "map") { S.floor = 3; S.screen = "map"; render(); return; }
  const node = { id: "shot", floor: 4, col: 0, kind: "elite", next: [] };
  S.currentNode = node;
  startCombat(node);
  // A mid-fight hand that shows the plan: ember, vulnerable, a finisher.
  const c = S.combat;
  c.hand = [newCard("kindling"), newCard("redpen"), newCard("flurry", true), newCard("bellows"), newCard("ledgerstorm")];
  c.energy = 3; c.block = 9; c.strength = 1; c.turn = 3; c.chain = 2;
  if (c.enemies[0]) { c.enemies[0].ember = 3; c.enemies[0].vulnerable = 2; c.enemies[0].hp = Math.max(6, c.enemies[0].hp - 14); }
  if (c.enemies[1]) { c.enemies[1].ember = 1; c.enemies[1].hp = Math.max(5, c.enemies[1].hp - 8); }
  log("Played Kindling. The stacks catch.");
  log("One more card balances the books.");
  if (kind === "reward") {
    S.reward = { gold: 41, choices: ["inferno", "secondwind", "wildfire"], relic: "candle", elite: true };
    S.combat = null;
    S.screen = "reward";
  }
  render();
}

const shot = params.get("shot");
if (shot) setupShot(shot);
else render();
