export type SeaPoint = { x: number; y: number; jump?: boolean };

const NODES: Record<string, { x: number; y: number }> = {
  "Vancouver": { x: 156, y: 110.2 },
  "Seattle": { x: 159.2, y: 117.6 },
  "Portland": { x: 166.8, y: 127.2 },
  "San Francisco": { x: 159.9, y: 145.1 },
  "Los Angeles": { x: 170.6, y: 155.3 },
  "San Diego": { x: 178.5, y: 164.2 },
  "Houston": { x: 234.3, y: 167.3 },
  "New Orleans": { x: 249.1, y: 166.7 },
  "Miami": { x: 276.6, y: 178.4 },
  "New York": { x: 294.4, y: 136.9 },
  "Boston": { x: 302, y: 132.2 },
  "Halifax": { x: 322.9, y: 125.9 },
  "London": { x: 499.6, y: 106.9 },
  "Spain": { x: 476.5, y: 129.4 },
  "France": { x: 496.7, y: 121.7 },
  "Norway": { x: 514.7, y: 82.1 },
  "India": { x: 702.7, y: 197.2 },
  "Singapore": { x: 788.4, y: 246.3 },
  "Japan": { x: 889.1, y: 150.9 },
  "Sydney": { x: 920, y: 344.1 },
  "oVan": { x: 118, y: 108 },
  "oSea": { x: 112, y: 120 },
  "oPor": { x: 112, y: 132 },
  "oSf": { x: 112, y: 146 },
  "oLa": { x: 118, y: 158 },
  "oSd": { x: 124, y: 174 },
  "pacS": { x: 160, y: 240 },
  "pacS2": { x: 185, y: 330 },
  "pacS3": { x: 200, y: 395 },
  "drakeW": { x: 230, y: 418 },
  "drakeE": { x: 440, y: 418 },
  "atlS": { x: 445, y: 300 },
  "atlM": { x: 420, y: 210 },
  "gulfW": { x: 234, y: 176 },
  "nolaS": { x: 250, y: 176 },
  "strait": { x: 271, y: 182 },
  "oMia": { x: 320, y: 180 },
  "oNyc": { x: 350, y: 142 },
  "oBos": { x: 360, y: 128 },
  "oHal": { x: 390, y: 118 },
  "oSpain": { x: 450, y: 142 },
  "spW": { x: 462, y: 136 },
  "oFrance": { x: 462, y: 124 },
  "frW": { x: 484, y: 122 },
  "britW": { x: 460, y: 100 },
  "scotN": { x: 460, y: 82 },
  "northE": { x: 506, y: 82 },
  "oLondon": { x: 506, y: 94 },
  "oNorway": { x: 500, y: 78 },
  "wAfr": { x: 430, y: 230 },
  "wAfrS": { x: 455, y: 330 },
  "capeS": { x: 545, y: 368 },
  "eAfr": { x: 660, y: 310 },
  "arab": { x: 655, y: 225 },
  "oIndia": { x: 665, y: 205 },
  "indS": { x: 730, y: 260 },
  "singOcean": { x: 824, y: 278 },
  "singE4": { x: 824, y: 264 },
  "singE3": { x: 815, y: 264 },
  "singE2": { x: 805, y: 261 },
  "singE1": { x: 802, y: 258 },
  "singDoor": { x: 796, y: 246 },
  "ngN": { x: 863, y: 249 },
  "ngW": { x: 863, y: 278 },
  "pacSth": { x: 960, y: 250 },
  "pacE": { x: 960, y: 170 },
  "japE": { x: 910, y: 156 },
  "japDoor": { x: 900, y: 150 },
  "oSyd": { x: 934, y: 344 },
  "sydN": { x: 948, y: 300 },
  "sydPac": { x: 970, y: 250 },
  "pacSW": { x: 140, y: 250 },
  "edgeL": { x: 0, y: 155 },
  "edgeR": { x: 1000, y: 155 },
  "edgeLS": { x: 0, y: 250 },
  "edgeRS": { x: 1000, y: 250 },
};

const LINKS: ReadonlyArray<readonly [string, string] | readonly [string, string, "wrap"]> = [
  ["oVan", "Vancouver"],
  ["oSea", "Seattle"],
  ["oPor", "Portland"],
  ["oSf", "San Francisco"],
  ["oLa", "Los Angeles"],
  ["oSd", "San Diego"],
  ["oVan", "oSea"],
  ["oSea", "oPor"],
  ["oPor", "oSf"],
  ["oSf", "oLa"],
  ["oLa", "oSd"],
  ["oSd", "pacS"],
  ["pacS", "pacS2"],
  ["pacS2", "pacS3"],
  ["pacS3", "drakeW"],
  ["drakeW", "drakeE"],
  ["drakeE", "atlS"],
  ["atlS", "atlM"],
  ["atlM", "oMia"],
  ["oMia", "Miami"],
  ["oMia", "strait"],
  ["strait", "nolaS"],
  ["nolaS", "gulfW"],
  ["gulfW", "Houston"],
  ["nolaS", "New Orleans"],
  ["oMia", "oNyc"],
  ["oNyc", "New York"],
  ["oNyc", "oBos"],
  ["oBos", "Boston"],
  ["oBos", "oHal"],
  ["oHal", "Halifax"],
  ["oHal", "oSpain"],
  ["oSpain", "spW"],
  ["spW", "Spain"],
  ["oSpain", "oFrance"],
  ["oFrance", "frW"],
  ["frW", "France"],
  ["oFrance", "britW"],
  ["britW", "scotN"],
  ["scotN", "northE"],
  ["northE", "oLondon"],
  ["oLondon", "London"],
  ["northE", "oNorway"],
  ["oNorway", "Norway"],
  ["oSpain", "wAfr"],
  ["wAfr", "wAfrS"],
  ["wAfrS", "capeS"],
  ["capeS", "eAfr"],
  ["eAfr", "arab"],
  ["arab", "oIndia"],
  ["oIndia", "India"],
  ["oIndia", "indS"],
  ["indS", "singOcean"],
  ["singOcean", "singE4"],
  ["singE4", "singE3"],
  ["singE3", "singE2"],
  ["singE2", "singE1"],
  ["singE1", "singDoor"],
  ["singDoor", "Singapore"],
  ["singOcean", "ngW"],
  ["ngW", "ngN"],
  ["ngN", "pacSth"],
  ["pacSth", "pacE"],
  ["pacE", "japE"],
  ["japE", "japDoor"],
  ["japDoor", "Japan"],
  ["pacE", "sydPac"],
  ["sydPac", "sydN"],
  ["sydN", "oSyd"],
  ["oSyd", "Sydney"],
  ["oSf", "edgeL"],
  ["edgeR", "japE"],
  ["sydPac", "edgeRS"],
  ["edgeLS", "pacSW"],
  ["pacSW", "pacS"],
  ["edgeL", "edgeR", "wrap"],
  ["edgeLS", "edgeRS", "wrap"],
];

export const COASTAL_PORTS = [
  "Vancouver",
  "Seattle",
  "Portland",
  "San Francisco",
  "Los Angeles",
  "San Diego",
  "Houston",
  "New Orleans",
  "Miami",
  "New York",
  "Boston",
  "Halifax",
  "London",
  "Spain",
  "France",
  "Norway",
  "India",
  "Singapore",
  "Japan",
  "Sydney",
] as const;

export type CoastalPort = (typeof COASTAL_PORTS)[number];

/** Ambient order. Each hop follows the sea graph, including the spur into the gulf and back. */
export const COASTAL_VOYAGE: readonly CoastalPort[] = [
  "Vancouver",
  "Seattle",
  "Portland",
  "San Francisco",
  "Los Angeles",
  "San Diego",
  "Miami",
  "New Orleans",
  "Houston",
  "New Orleans",
  "New York",
  "Boston",
  "Halifax",
  "Spain",
  "France",
  "London",
  "Norway",
  "India",
  "Singapore",
  "Japan",
  "Sydney",
];

type Half = { to: string; wrap: boolean };

const ADJ = new Map<string, Half[]>();
for (const link of LINKS) {
  const wrap = link[2] === "wrap";
  const [a, b] = link;
  const left = ADJ.get(a) ?? [];
  left.push({ to: b, wrap });
  ADJ.set(a, left);
  const right = ADJ.get(b) ?? [];
  right.push({ to: a, wrap });
  ADJ.set(b, right);
}

function lengthOf(points: SeaPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].jump) continue;
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
}

export type SeaRoute = { points: SeaPoint[]; nodes: string[] };

/** Shortest sea path. A jump is the date line: the boat leaves one edge and reappears on the other. */
export function seaRoute(from: string, to: string): SeaRoute {
  const start = NODES[from];
  if (!start || !NODES[to]) return { points: [], nodes: [] };
  if (from === to) return { points: [{ x: start.x, y: start.y }], nodes: [from] };

  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, { node: string; wrap: boolean }>();
  const used = new Set<string>();
  while (used.size < Object.keys(NODES).length) {
    let best: string | null = null;
    let bestD = Infinity;
    for (const [name, d] of dist) {
      if (!used.has(name) && d < bestD) {
        best = name;
        bestD = d;
      }
    }
    if (best == null) break;
    if (best === to) break;
    used.add(best);
    const here = NODES[best];
    for (const edge of ADJ.get(best) ?? []) {
      const there = NODES[edge.to];
      const weight = edge.wrap ? 0 : Math.hypot(here.x - there.x, here.y - there.y);
      const next = bestD + weight;
      if (next < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, next);
        prev.set(edge.to, { node: best, wrap: edge.wrap });
      }
    }
  }

  const chain: { name: string; wrap: boolean }[] = [];
  let cursor = to;
  while (cursor !== from) {
    const step = prev.get(cursor);
    if (!step) return { points: [], nodes: [] };
    chain.push({ name: cursor, wrap: step.wrap });
    cursor = step.node;
  }
  chain.reverse();
  const points: SeaPoint[] = [{ x: start.x, y: start.y }];
  const nodes = [from];
  for (const step of chain) {
    const node = NODES[step.name];
    points.push({ x: node.x, y: node.y, jump: step.wrap || undefined });
    nodes.push(step.name);
  }
  return { points, nodes };
}

export function seaPath(from: string, to: string): SeaPoint[] {
  return seaRoute(from, to).points;
}

export function seaPathLength(points: SeaPoint[]): number {
  return lengthOf(points);
}
