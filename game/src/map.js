// The run map: ten floors of branching rooms, ending in the boss.
// Node kinds: battle, elite, rest, shop, event, boss.

export const FLOORS = 10;

export function buildMap(rng) {
  const rows = [];
  for (let floor = 1; floor <= FLOORS; floor++) {
    if (floor === FLOORS) {
      rows.push([{ id: `f${floor}-0`, floor, col: 1, kind: "boss", next: [] }]);
      continue;
    }
    const width = floor === 1 ? 2 : 2 + Math.floor(rng() * 2); // 2 or 3
    const row = [];
    for (let col = 0; col < width; col++) {
      row.push({ id: `f${floor}-${col}`, floor, col, kind: kindFor(floor, rng), next: [] });
    }
    rows.push(row);
  }
  // Wire each node to one or two nodes on the floor above, and make sure
  // every node above has at least one way in.
  for (let f = 0; f < rows.length - 1; f++) {
    const here = rows[f], above = rows[f + 1];
    for (const node of here) {
      const targets = new Set();
      targets.add(above[Math.min(above.length - 1, Math.max(0, node.col + Math.floor(rng() * 3) - 1))].id);
      if (rng() < 0.55) targets.add(above[Math.floor(rng() * above.length)].id);
      node.next = [...targets];
    }
    for (const up of above) {
      if (!here.some((n) => n.next.includes(up.id))) {
        here[Math.floor(rng() * here.length)].next.push(up.id);
      }
    }
  }
  return rows;
}

function kindFor(floor, rng) {
  if (floor === 1) return "battle";
  if (floor === 5) return rng() < 0.5 ? "rest" : "shop";
  if (floor === 9) return rng() < 0.6 ? "rest" : "elite";
  const roll = rng();
  if (roll < 0.52) return "battle";
  if (roll < 0.66) return "elite";
  if (roll < 0.78) return "event";
  if (roll < 0.89) return "rest";
  return "shop";
}

export const NODE_META = {
  battle: { icon: "⚔", label: "Battle" },
  elite:  { icon: "♛", label: "Elite" },
  rest:   { icon: "☕", label: "Rest" },
  shop:   { icon: "¤", label: "Shop" },
  event:  { icon: "?", label: "Event" },
  boss:   { icon: "⚖", label: "The Final Balance" },
};

export function nodeById(rows, id) {
  for (const row of rows) for (const node of row) if (node.id === id) return node;
  return null;
}
