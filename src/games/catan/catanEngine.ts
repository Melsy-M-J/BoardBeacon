import { AIDifficulty } from '../../types';

export type ResourceType = 'wood' | 'brick' | 'sheep' | 'wheat' | 'ore';
export type TerrainType = ResourceType | 'desert';
export type Owner = 'player' | 'ai';
export type DevCardType = 'knight' | 'vp' | 'road_building' | 'year_of_plenty' | 'monopoly';

export type ResourceMap = Record<ResourceType, number>;

export interface HexTile {
  id: number;
  q: number;
  r: number;
  cx: number;
  cy: number;
  terrain: TerrainType;
  numberToken: number | null;
  pips: number;
}

export interface BoardVertex {
  id: number;
  x: number;
  y: number;
  hexIds: number[];
  edgeIds: number[];
  neighborVertexIds: number[];
  port: PortType | null;
}

export interface BoardEdge {
  id: number;
  v1: number;
  v2: number;
  hexIds: number[];
  isCoastal: boolean;
}

export type PortType =
  | '3:1'
  | 'wood'
  | 'brick'
  | 'sheep'
  | 'wheat'
  | 'ore';

export interface CoastalPort {
  edgeId: number;
  v1: number;
  v2: number;
  type: PortType;
  x: number;
  y: number;
  mx: number;
  my: number;
}

export interface BuildingPiece {
  owner: Owner;
  type: 'settlement' | 'city';
}

export type CatanPhase =
  | 'setup_p1_settlement'
  | 'setup_p1_road'
  | 'setup_p2_settlement'
  | 'setup_p2_road'
  | 'need_roll'
  | 'discard_excess'
  | 'move_robber'
  | 'action'
  | 'road_building_1'
  | 'road_building_2'
  | 'ai_thinking'
  | 'game_over';

export interface PlayerBoardState {
  resources: ResourceMap;
  devCards: DevCardType[];
  newDevCards: DevCardType[];
  knightsPlayed: number;
  vpCards: number;
  settlementsBuilt: number;
  citiesBuilt: number;
  roadsBuilt: number;
}

export interface CatanState {
  hexes: HexTile[];
  vertices: BoardVertex[];
  edges: BoardEdge[];
  ports: CoastalPort[];
  buildings: Record<number, BuildingPiece>; // vertexId -> piece
  roads: Record<number, Owner>; // edgeId -> owner
  robberHexId: number;
  devDeck: DevCardType[];
  player: PlayerBoardState;
  ai: PlayerBoardState;
  phase: CatanPhase;
  turnOwner: Owner;
  setupAnchorVertex: number | null;
  lastDice: [number, number] | null;
  lastRollTotal: number | null;
  discardRequired: number;
  robberReason: 'roll7' | 'knight' | null;
  devCardPlayedThisTurn: boolean;
  longestRoadOwner: Owner | null;
  longestRoadLength: { player: number; ai: number };
  largestArmyOwner: Owner | null;
  winner: Owner | null;
  lastActionSummary: string;
}

export const RESOURCE_TYPES: ResourceType[] = ['wood', 'brick', 'sheep', 'wheat', 'ore'];

export const RESOURCE_META: Record<
  ResourceType,
  { label: string; short: string; emoji: string; color: string; bg: string }
> = {
  wood: { label: 'Lumber', short: 'Wood', emoji: '🌲', color: '#34d399', bg: '#064e3b' },
  brick: { label: 'Brick', short: 'Brick', emoji: '🧱', color: '#f97316', bg: '#7c2d12' },
  sheep: { label: 'Wool', short: 'Sheep', emoji: '🐑', color: '#a3e635', bg: '#365314' },
  wheat: { label: 'Grain', short: 'Wheat', emoji: '🌾', color: '#facc15', bg: '#713f12' },
  ore: { label: 'Ore', short: 'Ore', emoji: '⛰️', color: '#94a3b8', bg: '#334155' },
};

export const BUILD_COSTS: Record<'road' | 'settlement' | 'city' | 'dev_card', Partial<ResourceMap>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
  dev_card: { sheep: 1, wheat: 1, ore: 1 },
};

export const DEV_CARD_META: Record<
  DevCardType,
  { name: string; emoji: string; description: string }
> = {
  knight: {
    name: 'Knight',
    emoji: '⚔️',
    description: 'Move the Robber to block a tile, steal 1 card, and advance toward Largest Army (3+).',
  },
  vp: {
    name: 'Victory Point',
    emoji: '👑',
    description: '+1 Victory Point immediately toward the 10 VP goal.',
  },
  road_building: {
    name: 'Road Building',
    emoji: '🛤️',
    description: 'Place 2 free Roads immediately on valid edges.',
  },
  year_of_plenty: {
    name: 'Year of Plenty',
    emoji: '🌽',
    description: 'Take any 2 resource cards of your choice from the bank.',
  },
  monopoly: {
    name: 'Monopoly',
    emoji: '⚖️',
    description: 'Claim all cards of one resource type from your opponent.',
  },
};

export const MAX_SETTLEMENTS = 5;
export const MAX_CITIES = 4;
export const MAX_ROADS = 15;
export const TARGET_VP = 10;

export const BOARD_WIDTH = 600;
export const BOARD_HEIGHT = 520;
const HEX_RADIUS = 53;
const CENTER_X = BOARD_WIDTH / 2;
const CENTER_Y = BOARD_HEIGHT / 2;

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getTokenPips(token: number | null): number {
  if (!token) return 0;
  return 6 - Math.abs(7 - token);
}

export function emptyResources(): ResourceMap {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

export function totalResourceCount(res: ResourceMap): number {
  return res.wood + res.brick + res.sheep + res.wheat + res.ore;
}

export function canAfford(res: ResourceMap, cost: Partial<ResourceMap>): boolean {
  for (const r of RESOURCE_TYPES) {
    if ((res[r] || 0) < (cost[r] || 0)) return false;
  }
  return true;
}

export function deductCost(res: ResourceMap, cost: Partial<ResourceMap>): ResourceMap {
  return {
    wood: res.wood - (cost.wood || 0),
    brick: res.brick - (cost.brick || 0),
    sheep: res.sheep - (cost.sheep || 0),
    wheat: res.wheat - (cost.wheat || 0),
    ore: res.ore - (cost.ore || 0),
  };
}

export function addResources(res: ResourceMap, delta: Partial<ResourceMap>): ResourceMap {
  return {
    wood: res.wood + (delta.wood || 0),
    brick: res.brick + (delta.brick || 0),
    sheep: res.sheep + (delta.sheep || 0),
    wheat: res.wheat + (delta.wheat || 0),
    ore: res.ore + (delta.ore || 0),
  };
}

function createEmptyPlayerState(): PlayerBoardState {
  return {
    resources: emptyResources(),
    devCards: [],
    newDevCards: [],
    knightsPlayed: 0,
    vpCards: 0,
    settlementsBuilt: 0,
    citiesBuilt: 0,
    roadsBuilt: 0,
  };
}

export function createInitialCatanState(): CatanState {
  const terrains: TerrainType[] = shuffleArray([
    'wood', 'wood', 'wood', 'wood',
    'brick', 'brick', 'brick',
    'sheep', 'sheep', 'sheep', 'sheep',
    'wheat', 'wheat', 'wheat', 'wheat',
    'ore', 'ore', 'ore',
    'desert',
  ]);

  const tokens = shuffleArray([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
  let tokenCursor = 0;

  const axialCoords: Array<[number, number]> = [];
  for (let r = -2; r <= 2; r++) {
    const q1 = Math.max(-2, -r - 2);
    const q2 = Math.min(2, -r + 2);
    for (let q = q1; q <= q2; q++) {
      axialCoords.push([q, r]);
    }
  }

  const hexes: HexTile[] = axialCoords.map(([q, r], id) => {
    const terrain = terrains[id];
    const token = terrain === 'desert' ? null : tokens[tokenCursor++];
    const cx = CENTER_X + HEX_RADIUS * Math.sqrt(3) * (q + r / 2);
    const cy = CENTER_Y + HEX_RADIUS * 1.5 * r;
    return {
      id,
      q,
      r,
      cx,
      cy,
      terrain,
      numberToken: token,
      pips: getTokenPips(token),
    };
  });

  // Ensure 6 and 8 aren't overwhelmingly clumped when generated: simple swap pass if two 6/8 touch
  const hexCenterDist = (a: HexTile, b: HexTile) => Math.hypot(a.cx - b.cx, a.cy - b.cy);
  const redHexes = hexes.filter((h) => h.numberToken === 6 || h.numberToken === 8);
  const nonRedHexes = hexes.filter(
    (h) => h.terrain !== 'desert' && h.numberToken !== 6 && h.numberToken !== 8
  );
  for (const h1 of redHexes) {
    for (const h2 of redHexes) {
      if (h1.id < h2.id && hexCenterDist(h1, h2) < HEX_RADIUS * 2.1) {
        const swapTarget = nonRedHexes.find((cand) =>
          redHexes.every((rh) => rh.id === h2.id || hexCenterDist(cand, rh) > HEX_RADIUS * 2.1)
        );
        if (swapTarget) {
          const tempTok = h2.numberToken;
          h2.numberToken = swapTarget.numberToken;
          h2.pips = getTokenPips(h2.numberToken);
          swapTarget.numberToken = tempTok;
          swapTarget.pips = getTokenPips(swapTarget.numberToken);
        }
      }
    }
  }

  // Build vertices and edges geometrically
  const vertexMap = new Map<string, BoardVertex>();
  const vertices: BoardVertex[] = [];
  const edgeMap = new Map<string, BoardEdge>();
  const edges: BoardEdge[] = [];

  const getOrCreateVertex = (x: number, y: number, hexId: number): number => {
    const key = `${Math.round(x * 10)}:${Math.round(y * 10)}`;
    const existing = vertexMap.get(key);
    if (existing) {
      if (!existing.hexIds.includes(hexId)) existing.hexIds.push(hexId);
      return existing.id;
    }
    const v: BoardVertex = {
      id: vertices.length,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      hexIds: [hexId],
      edgeIds: [],
      neighborVertexIds: [],
      port: null,
    };
    vertices.push(v);
    vertexMap.set(key, v);
    return v.id;
  };

  const getOrCreateEdge = (v1: number, v2: number, hexId: number) => {
    const a = Math.min(v1, v2);
    const b = Math.max(v1, v2);
    const key = `${a}-${b}`;
    const existing = edgeMap.get(key);
    if (existing) {
      if (!existing.hexIds.includes(hexId)) existing.hexIds.push(hexId);
      return existing.id;
    }
    const e: BoardEdge = {
      id: edges.length,
      v1: a,
      v2: b,
      hexIds: [hexId],
      isCoastal: false,
    };
    edges.push(e);
    edgeMap.set(key, e);
    vertices[a].edgeIds.push(e.id);
    vertices[b].edgeIds.push(e.id);
    if (!vertices[a].neighborVertexIds.includes(b)) vertices[a].neighborVertexIds.push(b);
    if (!vertices[b].neighborVertexIds.includes(a)) vertices[b].neighborVertexIds.push(a);
    return e.id;
  };

  for (const hex of hexes) {
    const corners: number[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      const vx = hex.cx + HEX_RADIUS * Math.cos(angle);
      const vy = hex.cy + HEX_RADIUS * Math.sin(angle);
      corners.push(getOrCreateVertex(vx, vy, hex.id));
    }
    for (let i = 0; i < 6; i++) {
      getOrCreateEdge(corners[i], corners[(i + 1) % 6], hex.id);
    }
  }

  for (const edge of edges) {
    edge.isCoastal = edge.hexIds.length === 1;
  }

  // Place 9 Maritime Ports evenly around coastal perimeter
  const coastalEdges = edges
    .filter((e) => e.isCoastal)
    .sort((a, b) => {
      const maX = (vertices[a.v1].x + vertices[a.v2].x) / 2 - CENTER_X;
      const maY = (vertices[a.v1].y + vertices[a.v2].y) / 2 - CENTER_Y;
      const mbX = (vertices[b.v1].x + vertices[b.v2].x) / 2 - CENTER_X;
      const mbY = (vertices[b.v1].y + vertices[b.v2].y) / 2 - CENTER_Y;
      return Math.atan2(maY, maX) - Math.atan2(mbY, mbX);
    });

  const portTypes: PortType[] = shuffleArray([
    '3:1', '3:1', '3:1', '3:1',
    'wood', 'brick', 'sheep', 'wheat', 'ore',
  ]);
  const ports: CoastalPort[] = [];
  const stepIndices = [0, 3, 7, 10, 13, 17, 20, 23, 27];
  stepIndices.forEach((coastIdx, i) => {
    const edge = coastalEdges[coastIdx % coastalEdges.length];
    const pType = portTypes[i];
    const vA = vertices[edge.v1];
    const vB = vertices[edge.v2];
    const mx = (vA.x + vB.x) / 2;
    const my = (vA.y + vB.y) / 2;
    const dx = mx - CENTER_X;
    const dy = my - CENTER_Y;
    const len = Math.hypot(dx, dy) || 1;
    const px = mx + (dx / len) * 26;
    const py = my + (dy / len) * 26;
    vA.port = pType;
    vB.port = pType;
    ports.push({
      edgeId: edge.id,
      v1: edge.v1,
      v2: edge.v2,
      type: pType,
      x: Number(px.toFixed(1)),
      y: Number(py.toFixed(1)),
      mx: Number(mx.toFixed(1)),
      my: Number(my.toFixed(1)),
    });
  });

  const desertHex = hexes.find((h) => h.terrain === 'desert') || hexes[0];

  const devDeck: DevCardType[] = shuffleArray([
    ...Array<DevCardType>(14).fill('knight'),
    ...Array<DevCardType>(5).fill('vp'),
    ...Array<DevCardType>(2).fill('road_building'),
    ...Array<DevCardType>(2).fill('year_of_plenty'),
    ...Array<DevCardType>(2).fill('monopoly'),
  ]);

  return {
    hexes,
    vertices,
    edges,
    ports,
    buildings: {},
    roads: {},
    robberHexId: desertHex.id,
    devDeck,
    player: createEmptyPlayerState(),
    ai: createEmptyPlayerState(),
    phase: 'setup_p1_settlement',
    turnOwner: 'player',
    setupAnchorVertex: null,
    lastDice: null,
    lastRollTotal: null,
    discardRequired: 0,
    robberReason: null,
    devCardPlayedThisTurn: false,
    longestRoadOwner: null,
    longestRoadLength: { player: 0, ai: 0 },
    largestArmyOwner: null,
    winner: null,
    lastActionSummary: 'Setup Round 1: Place your first Settlement on any bright intersection.',
  };
}

export function getPlayerPorts(state: CatanState, owner: Owner): Set<PortType> {
  const owned = new Set<PortType>();
  for (const [vIdStr, piece] of Object.entries(state.buildings)) {
    if (piece.owner === owner) {
      const v = state.vertices[Number(vIdStr)];
      if (v?.port) owned.add(v.port);
    }
  }
  return owned;
}

export function getBestTradeRatio(state: CatanState, owner: Owner, give: ResourceType): number {
  const ports = getPlayerPorts(state, owner);
  if (ports.has(give)) return 2;
  if (ports.has('3:1')) return 3;
  return 4;
}

export function computeLongestRoadForOwner(state: CatanState, owner: Owner): number {
  const ownedEdges = state.edges.filter((e) => state.roads[e.id] === owner);
  if (ownedEdges.length === 0) return 0;

  const adj = new Map<number, number[]>();
  for (const e of ownedEdges) {
    if (!adj.has(e.v1)) adj.set(e.v1, []);
    if (!adj.has(e.v2)) adj.set(e.v2, []);
    adj.get(e.v1)!.push(e.id);
    adj.get(e.v2)!.push(e.id);
  }

  let best = 0;
  const usedEdges = new Set<number>();

  const dfs = (vertexId: number, currentLen: number) => {
    if (currentLen > best) best = currentLen;
    const blockingPiece = state.buildings[vertexId];
    // Opponent settlement/city breaks continuous road pass-through after arriving
    if (currentLen > 0 && blockingPiece && blockingPiece.owner !== owner) {
      return;
    }

    const incident = adj.get(vertexId) || [];
    for (const eId of incident) {
      if (usedEdges.has(eId)) continue;
      const edge = state.edges[eId];
      const nextV = edge.v1 === vertexId ? edge.v2 : edge.v1;
      usedEdges.add(eId);
      dfs(nextV, currentLen + 1);
      usedEdges.delete(eId);
    }
  };

  for (const startV of adj.keys()) {
    dfs(startV, 0);
  }

  return best;
}

export function updateBonusesAndWinner(state: CatanState): CatanState {
  const pRoad = computeLongestRoadForOwner(state, 'player');
  const aRoad = computeLongestRoadForOwner(state, 'ai');

  let longestOwner = state.longestRoadOwner;
  if (longestOwner) {
    const holderLen = longestOwner === 'player' ? pRoad : aRoad;
    const otherOwner: Owner = longestOwner === 'player' ? 'ai' : 'player';
    const otherLen = otherOwner === 'player' ? pRoad : aRoad;
    if (holderLen < 5) {
      longestOwner = otherLen >= 5 ? otherOwner : null;
    } else if (otherLen > holderLen) {
      longestOwner = otherOwner;
    }
  } else {
    if (pRoad >= 5 && pRoad > aRoad) longestOwner = 'player';
    else if (aRoad >= 5 && aRoad > pRoad) longestOwner = 'ai';
  }

  const pKnights = state.player.knightsPlayed;
  const aKnights = state.ai.knightsPlayed;
  let armyOwner = state.largestArmyOwner;
  if (armyOwner) {
    const holderKnights = armyOwner === 'player' ? pKnights : aKnights;
    const otherOwner: Owner = armyOwner === 'player' ? 'ai' : 'player';
    const otherKnights = otherOwner === 'player' ? pKnights : aKnights;
    if (otherKnights > holderKnights && otherKnights >= 3) {
      armyOwner = otherOwner;
    }
  } else {
    if (pKnights >= 3 && pKnights > aKnights) armyOwner = 'player';
    else if (aKnights >= 3 && aKnights > pKnights) armyOwner = 'ai';
  }

  const next: CatanState = {
    ...state,
    longestRoadOwner: longestOwner,
    longestRoadLength: { player: pRoad, ai: aRoad },
    largestArmyOwner: armyOwner,
  };

  const playerVp = computeVictoryPoints(next, 'player', true);
  const aiVp = computeVictoryPoints(next, 'ai', true);

  if (playerVp >= TARGET_VP) {
    return { ...next, winner: 'player', phase: 'game_over' };
  }
  if (aiVp >= TARGET_VP) {
    return { ...next, winner: 'ai', phase: 'game_over' };
  }
  return next;
}

export function computeVictoryPoints(
  state: CatanState,
  owner: Owner,
  includeHiddenVpCards: boolean
): number {
  const p = owner === 'player' ? state.player : state.ai;
  let vp = p.settlementsBuilt * 1 + p.citiesBuilt * 2;
  if (state.longestRoadOwner === owner) vp += 2;
  if (state.largestArmyOwner === owner) vp += 2;
  if (includeHiddenVpCards) vp += p.vpCards;
  return vp;
}

export function getValidSetupSettlementVertices(state: CatanState): number[] {
  return state.vertices
    .filter((v) => {
      if (state.buildings[v.id]) return false;
      return v.neighborVertexIds.every((nId) => !state.buildings[nId]);
    })
    .map((v) => v.id);
}

export function getValidSetupRoadEdges(state: CatanState, anchorVertexId: number): number[] {
  const v = state.vertices[anchorVertexId];
  if (!v) return [];
  return v.edgeIds.filter((eId) => !state.roads[eId]);
}

export function getValidSettlementVertices(state: CatanState, owner: Owner): number[] {
  const p = owner === 'player' ? state.player : state.ai;
  if (p.settlementsBuilt >= MAX_SETTLEMENTS) return [];
  return state.vertices
    .filter((v) => {
      if (state.buildings[v.id]) return false;
      if (v.neighborVertexIds.some((nId) => state.buildings[nId])) return false;
      return v.edgeIds.some((eId) => state.roads[eId] === owner);
    })
    .map((v) => v.id);
}

export function getValidCityVertices(state: CatanState, owner: Owner): number[] {
  const p = owner === 'player' ? state.player : state.ai;
  if (p.citiesBuilt >= MAX_CITIES) return [];
  return Object.entries(state.buildings)
    .filter(([, piece]) => piece.owner === owner && piece.type === 'settlement')
    .map(([vId]) => Number(vId));
}

export function getValidRoadEdges(state: CatanState, owner: Owner): number[] {
  const p = owner === 'player' ? state.player : state.ai;
  if (p.roadsBuilt >= MAX_ROADS) return [];
  return state.edges
    .filter((edge) => {
      if (state.roads[edge.id]) return false;
      const checkEndpoint = (vId: number) => {
        const b = state.buildings[vId];
        if (b) return b.owner === owner;
        return state.vertices[vId].edgeIds.some((eId) => state.roads[eId] === owner);
      };
      return checkEndpoint(edge.v1) || checkEndpoint(edge.v2);
    })
    .map((e) => e.id);
}

export function grantSetupSecondResources(state: CatanState, vertexId: number, owner: Owner): CatanState {
  const v = state.vertices[vertexId];
  const gained = emptyResources();
  for (const hexId of v.hexIds) {
    const hex = state.hexes[hexId];
    if (hex && hex.terrain !== 'desert') {
      gained[hex.terrain] += 1;
    }
  }
  if (owner === 'player') {
    return {
      ...state,
      player: {
        ...state.player,
        resources: addResources(state.player.resources, gained),
      },
    };
  }
  return {
    ...state,
    ai: {
      ...state.ai,
      resources: addResources(state.ai.resources, gained),
    },
  };
}

export function distributeDiceResources(
  state: CatanState,
  rollTotal: number
): { nextState: CatanState; playerGained: ResourceMap; aiGained: ResourceMap } {
  const playerGained = emptyResources();
  const aiGained = emptyResources();

  for (const hex of state.hexes) {
    if (hex.id === state.robberHexId) continue;
    if (hex.numberToken !== rollTotal || hex.terrain === 'desert') continue;

    for (const v of state.vertices) {
      if (!v.hexIds.includes(hex.id)) continue;
      const piece = state.buildings[v.id];
      if (!piece) continue;
      const yieldAmt = piece.type === 'city' ? 2 : 1;
      if (piece.owner === 'player') {
        playerGained[hex.terrain] += yieldAmt;
      } else {
        aiGained[hex.terrain] += yieldAmt;
      }
    }
  }

  return {
    nextState: {
      ...state,
      player: {
        ...state.player,
        resources: addResources(state.player.resources, playerGained),
      },
      ai: {
        ...state.ai,
        resources: addResources(state.ai.resources, aiGained),
      },
    },
    playerGained,
    aiGained,
  };
}

export function autoDiscardHalf(res: ResourceMap): { remaining: ResourceMap; discardedCount: number } {
  const total = totalResourceCount(res);
  if (total <= 7) return { remaining: res, discardedCount: 0 };
  const toDiscard = Math.floor(total / 2);
  const next = { ...res };
  let removed = 0;
  // Discard most abundant resources first
  while (removed < toDiscard) {
    const sorted = [...RESOURCE_TYPES].sort((a, b) => next[b] - next[a]);
    const pick = sorted[0];
    if (next[pick] <= 0) break;
    next[pick] -= 1;
    removed += 1;
  }
  return { remaining: next, discardedCount: removed };
}

export function stealRandomResource(
  victimRes: ResourceMap
): { updatedVictim: ResourceMap; stolen: ResourceType | null } {
  const pool: ResourceType[] = [];
  for (const r of RESOURCE_TYPES) {
    for (let i = 0; i < victimRes[r]; i++) pool.push(r);
  }
  if (pool.length === 0) return { updatedVictim: victimRes, stolen: null };
  const picked = pool[Math.floor(Math.random() * pool.length)];
  return {
    updatedVictim: { ...victimRes, [picked]: victimRes[picked] - 1 },
    stolen: picked,
  };
}

export function hexHasOwnerBuilding(state: CatanState, hexId: number, owner: Owner): boolean {
  return state.vertices.some(
    (v) => v.hexIds.includes(hexId) && state.buildings[v.id]?.owner === owner
  );
}

// ============================================================
// AI DECISION ENGINE (Difficulty-Aware: Easy -> Impossible)
// ============================================================

function scoreVertexForSetup(
  state: CatanState,
  vertexId: number,
  owner: Owner,
  difficulty: AIDifficulty
): number {
  const v = state.vertices[vertexId];
  let score = 0;
  const seenTerrains = new Set<TerrainType>();

  for (const hexId of v.hexIds) {
    const hex = state.hexes[hexId];
    if (!hex || hex.terrain === 'desert') continue;
    score += hex.pips * 3;
    if (hex.terrain === 'wheat' || hex.terrain === 'ore') score += 1.5;
    if (hex.terrain === 'wood' || hex.terrain === 'brick') score += 1.5;
    seenTerrains.add(hex.terrain);
  }

  // Diversity bonus
  score += seenTerrains.size * 3.5;

  // Port synergy
  if (v.port) {
    score += v.port === '3:1' ? 3 : 2.5;
    if (
      v.port !== '3:1' &&
      v.hexIds.some((hId) => state.hexes[hId]?.terrain === v.port)
    ) {
      score += 4.5;
    }
  }

  // Synergy with already owned first settlement
  const existingOwned = Object.entries(state.buildings)
    .filter(([, p]) => p.owner === owner)
    .map(([id]) => Number(id));
  if (existingOwned.length > 0) {
    const alreadyTerrains = new Set<TerrainType>();
    for (const evId of existingOwned) {
      for (const hId of state.vertices[evId].hexIds) {
        const t = state.hexes[hId]?.terrain;
        if (t && t !== 'desert') alreadyTerrains.add(t);
      }
    }
    for (const t of seenTerrains) {
      if (!alreadyTerrains.has(t)) score += 4;
    }
  }

  if (difficulty === 'Easy') {
    score += Math.random() * 20;
  } else if (difficulty === 'Medium') {
    score += Math.random() * 5;
  }
  return score;
}

export function chooseAiSetupVertex(state: CatanState, difficulty: AIDifficulty): number {
  const valid = getValidSetupSettlementVertices(state);
  let bestId = valid[0];
  let bestScore = -Infinity;
  for (const vId of valid) {
    const sc = scoreVertexForSetup(state, vId, 'ai', difficulty);
    if (sc > bestScore) {
      bestScore = sc;
      bestId = vId;
    }
  }
  return bestId;
}

export function chooseAiSetupRoad(
  state: CatanState,
  anchorVertexId: number,
  difficulty: AIDifficulty
): number {
  const valid = getValidSetupRoadEdges(state, anchorVertexId);
  if (difficulty === 'Easy' || valid.length === 1) {
    return valid[Math.floor(Math.random() * valid.length)];
  }

  // Prefer edges pointing toward open high-pip expansion spots or ports
  let bestEdge = valid[0];
  let bestScore = -Infinity;
  for (const eId of valid) {
    const edge = state.edges[eId];
    const farV = edge.v1 === anchorVertexId ? edge.v2 : edge.v1;
    let sc = 0;
    for (const nextEdgeId of state.vertices[farV].edgeIds) {
      const ne = state.edges[nextEdgeId];
      const v2 = ne.v1 === farV ? ne.v2 : ne.v1;
      if (
        !state.buildings[v2] &&
        state.vertices[v2].neighborVertexIds.every((n) => !state.buildings[n])
      ) {
        sc += scoreVertexForSetup(state, v2, 'ai', difficulty) * 0.4;
      }
    }
    if (state.vertices[farV].port) sc += 2;
    if (sc > bestScore) {
      bestScore = sc;
      bestEdge = eId;
    }
  }
  return bestEdge;
}

export function chooseAiRobberHex(state: CatanState, difficulty: AIDifficulty): number {
  const candidates = state.hexes.filter((h) => h.id !== state.robberHexId);
  if (difficulty === 'Easy') {
    return candidates[Math.floor(Math.random() * candidates.length)].id;
  }

  let bestId = candidates[0].id;
  let bestScore = -Infinity;
  for (const hex of candidates) {
    const hitsPlayer = hexHasOwnerBuilding(state, hex.id, 'player');
    const hitsAi = hexHasOwnerBuilding(state, hex.id, 'ai');
    let sc = 0;
    if (hitsPlayer) sc += 25 + hex.pips * 4;
    if (hitsAi) sc -= 30 + hex.pips * 3;
    if (hex.terrain === 'desert') sc -= 5;
    if (difficulty === 'Medium') sc += Math.random() * 6;
    if (sc > bestScore) {
      bestScore = sc;
      bestId = hex.id;
    }
  }
  return bestId;
}

export interface AiTurnResult {
  nextState: CatanState;
  actionsTaken: string[];
}

export function runAiTurnActions(state: CatanState, difficulty: AIDifficulty): AiTurnResult {
  let curr = state;
  const actionsTaken: string[] = [];

  // 1. Play Knight if Robber is blocking AI's hex (or aggressively on Hard/Impossible)
  const knightIdx = curr.ai.devCards.indexOf('knight');
  const robberOnAi = hexHasOwnerBuilding(curr, curr.robberHexId, 'ai');
  const shouldPlayKnight =
    knightIdx !== -1 &&
    !curr.devCardPlayedThisTurn &&
    (robberOnAi ||
      ((difficulty === 'Hard' || difficulty === 'Impossible') &&
        curr.ai.knightsPlayed === 2) ||
      (difficulty !== 'Easy' && Math.random() < 0.45));

  if (shouldPlayKnight) {
    const nextDev = [...curr.ai.devCards];
    nextDev.splice(knightIdx, 1);
    const targetHex = chooseAiRobberHex(curr, difficulty);
    let playerRes = curr.player.resources;
    let aiRes = curr.ai.resources;
    let stoleText = '';
    if (hexHasOwnerBuilding(curr, targetHex, 'player')) {
      const stealRes = stealRandomResource(playerRes);
      if (stealRes.stolen) {
        playerRes = stealRes.updatedVictim;
        aiRes = addResources(aiRes, { [stealRes.stolen]: 1 });
        stoleText = ` and stole 1 card`;
      }
    }
    curr = updateBonusesAndWinner({
      ...curr,
      robberHexId: targetHex,
      devCardPlayedThisTurn: true,
      player: { ...curr.player, resources: playerRes },
      ai: {
        ...curr.ai,
        devCards: nextDev,
        knightsPlayed: curr.ai.knightsPlayed + 1,
        resources: aiRes,
      },
    });
    actionsTaken.push(`AI played Knight${stoleText}`);
    if (curr.winner) return { nextState: curr, actionsTaken };
  }

  // 2. Strategic Maritime Trading on Medium / Hard / Impossible
  if (difficulty !== 'Easy') {
    for (let tradePass = 0; tradePass < 2; tradePass++) {
      const wantCity = getValidCityVertices(curr, 'ai').length > 0;
      const wantSettlement = getValidSettlementVertices(curr, 'ai').length > 0;

      // Determine needed resource
      let targetGoal: 'city' | 'settlement' | 'road' | null = null;
      if (wantCity && !canAfford(curr.ai.resources, BUILD_COSTS.city)) {
        targetGoal = 'city';
      } else if (wantSettlement && !canAfford(curr.ai.resources, BUILD_COSTS.settlement)) {
        targetGoal = 'settlement';
      } else if (
        getValidRoadEdges(curr, 'ai').length > 0 &&
        !canAfford(curr.ai.resources, BUILD_COSTS.road)
      ) {
        targetGoal = 'road';
      }

      if (!targetGoal) break;
      const goalCost = BUILD_COSTS[targetGoal];
      const missing = RESOURCE_TYPES.filter(
        (r) => (goalCost[r] || 0) > curr.ai.resources[r]
      );
      if (missing.length === 0) break;

      const needRes = missing[0];
      const tradeable = RESOURCE_TYPES.find((r) => {
        if (r === needRes) return false;
        const ratio = getBestTradeRatio(curr, 'ai', r);
        const reserve = goalCost[r] || 0;
        return curr.ai.resources[r] - reserve >= ratio;
      });

      if (!tradeable) break;
      const ratio = getBestTradeRatio(curr, 'ai', tradeable);
      curr = {
        ...curr,
        ai: {
          ...curr.ai,
          resources: addResources(
            deductCost(curr.ai.resources, { [tradeable]: ratio }),
            { [needRes]: 1 }
          ),
        },
      };
      actionsTaken.push(`AI traded ${ratio} ${tradeable} for 1 ${needRes}`);
    }
  }

  // 3. Build City (highest VP efficiency)
  let guard = 0;
  while (guard < 4) {
    guard++;
    const citySpots = getValidCityVertices(curr, 'ai');
    if (citySpots.length > 0 && canAfford(curr.ai.resources, BUILD_COSTS.city)) {
      if (difficulty === 'Easy' && Math.random() < 0.25) break;
      // Pick settlement with highest adjacent pip sum
      let pick = citySpots[0];
      let bestPips = -1;
      for (const vId of citySpots) {
        const pips = curr.vertices[vId].hexIds.reduce(
          (sum, hId) => sum + (curr.hexes[hId]?.pips || 0),
          0
        );
        if (pips > bestPips) {
          bestPips = pips;
          pick = vId;
        }
      }
      curr = updateBonusesAndWinner({
        ...curr,
        buildings: { ...curr.buildings, [pick]: { owner: 'ai', type: 'city' } },
        ai: {
          ...curr.ai,
          resources: deductCost(curr.ai.resources, BUILD_COSTS.city),
          settlementsBuilt: curr.ai.settlementsBuilt - 1,
          citiesBuilt: curr.ai.citiesBuilt + 1,
        },
      });
      actionsTaken.push('AI upgraded a Settlement to a City');
      if (curr.winner) return { nextState: curr, actionsTaken };
      continue;
    }

    // 4. Build Settlement
    const settleSpots = getValidSettlementVertices(curr, 'ai');
    if (settleSpots.length > 0 && canAfford(curr.ai.resources, BUILD_COSTS.settlement)) {
      let pick = settleSpots[0];
      let bestSc = -Infinity;
      for (const vId of settleSpots) {
        const sc = scoreVertexForSetup(curr, vId, 'ai', difficulty);
        if (sc > bestSc) {
          bestSc = sc;
          pick = vId;
        }
      }
      curr = updateBonusesAndWinner({
        ...curr,
        buildings: { ...curr.buildings, [pick]: { owner: 'ai', type: 'settlement' } },
        ai: {
          ...curr.ai,
          resources: deductCost(curr.ai.resources, BUILD_COSTS.settlement),
          settlementsBuilt: curr.ai.settlementsBuilt + 1,
        },
      });
      actionsTaken.push('AI built a new Settlement');
      if (curr.winner) return { nextState: curr, actionsTaken };
      continue;
    }

    // 5. Build Road (expand toward open spots or Longest Road)
    const roadSpots = getValidRoadEdges(curr, 'ai');
    const shouldBuildRoad =
      roadSpots.length > 0 &&
      canAfford(curr.ai.resources, BUILD_COSTS.road) &&
      (settleSpots.length === 0 ||
        curr.longestRoadLength.ai >= 4 ||
        difficulty === 'Easy' ||
        curr.ai.resources.wood >= 2);
    if (shouldBuildRoad) {
      // Score road edges toward open buildable vertices
      let pick = roadSpots[0];
      let bestRoadSc = -Infinity;
      for (const eId of roadSpots) {
        const edge = curr.edges[eId];
        let sc = 0;
        for (const vId of [edge.v1, edge.v2]) {
          if (
            !curr.buildings[vId] &&
            curr.vertices[vId].neighborVertexIds.every((n) => !curr.buildings[n])
          ) {
            sc += scoreVertexForSetup(curr, vId, 'ai', difficulty);
          }
        }
        if (difficulty === 'Easy') sc += Math.random() * 15;
        if (sc > bestRoadSc) {
          bestRoadSc = sc;
          pick = eId;
        }
      }
      curr = updateBonusesAndWinner({
        ...curr,
        roads: { ...curr.roads, [pick]: 'ai' },
        ai: {
          ...curr.ai,
          resources: deductCost(curr.ai.resources, BUILD_COSTS.road),
          roadsBuilt: curr.ai.roadsBuilt + 1,
        },
      });
      actionsTaken.push('AI built a Road');
      if (curr.winner) return { nextState: curr, actionsTaken };
      continue;
    }

    // 6. Buy Development Card
    if (
      curr.devDeck.length > 0 &&
      canAfford(curr.ai.resources, BUILD_COSTS.dev_card) &&
      (difficulty !== 'Easy' || Math.random() < 0.6)
    ) {
      const [drawn, ...restDeck] = curr.devDeck;
      const isVp = drawn === 'vp';
      curr = updateBonusesAndWinner({
        ...curr,
        devDeck: restDeck,
        ai: {
          ...curr.ai,
          resources: deductCost(curr.ai.resources, BUILD_COSTS.dev_card),
          vpCards: curr.ai.vpCards + (isVp ? 1 : 0),
          newDevCards: isVp ? curr.ai.newDevCards : [...curr.ai.newDevCards, drawn],
        },
      });
      actionsTaken.push('AI bought a Development Card');
      if (curr.winner) return { nextState: curr, actionsTaken };
      continue;
    }

    break;
  }

  // Promote AI's newly bought dev cards for next turn
  curr = {
    ...curr,
    ai: {
      ...curr.ai,
      devCards: [...curr.ai.devCards, ...curr.ai.newDevCards],
      newDevCards: [],
    },
  };

  return { nextState: curr, actionsTaken };
}
