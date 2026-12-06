import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import { AIDifficulty, GameComponentProps } from '../../types';
import { useMoveRecorder } from '../../hooks/useMoveRecorder';
import BaseGameContainer from '../../components/base/BaseGameContainer';
import { GameAudioContext } from '../../contexts/AudioContext';
import { AuthContext } from '../../contexts/AuthContext';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BUILD_COSTS,
  CatanState,
  DEV_CARD_META,
  DevCardType,
  MAX_CITIES,
  MAX_ROADS,
  MAX_SETTLEMENTS,
  RESOURCE_META,
  RESOURCE_TYPES,
  ResourceMap,
  ResourceType,
  TARGET_VP,
  addResources,
  autoDiscardHalf,
  canAfford,
  chooseAiRobberHex,
  chooseAiSetupRoad,
  chooseAiSetupVertex,
  computeVictoryPoints,
  createInitialCatanState,
  deductCost,
  distributeDiceResources,
  emptyResources,
  getBestTradeRatio,
  getPlayerPorts,
  getValidCityVertices,
  getValidRoadEdges,
  getValidSettlementVertices,
  getValidSetupRoadEdges,
  getValidSetupSettlementVertices,
  grantSetupSecondResources,
  hexHasOwnerBuilding,
  runAiTurnActions,
  stealRandomResource,
  totalResourceCount,
  updateBonusesAndWinner,
} from './catanEngine';
import {
  Dices,
  Hammer,
  ArrowLeftRight,
  Sparkles,
  Crown,
  Shield,
  Anchor,
  Check,
  X,
} from 'lucide-react';

type BuildMode = 'none' | 'road' | 'settlement' | 'city';
type SideTab = 'build' | 'dev' | 'trade';

const TERRAIN_STYLE: Record<
  string,
  { fill: string; stroke: string; badge: string; symbol: string; label: string }
> = {
  wood: { fill: '#14532d', stroke: '#22c55e', badge: '#052e16', symbol: '🌲', label: 'Forest' },
  brick: { fill: '#7c2d12', stroke: '#fb923c', badge: '#431407', symbol: '🧱', label: 'Hills' },
  sheep: { fill: '#3f6212', stroke: '#a3e635', badge: '#1a2e05', symbol: '🐑', label: 'Pasture' },
  wheat: { fill: '#854d0e', stroke: '#facc15', badge: '#422006', symbol: '🌾', label: 'Fields' },
  ore: { fill: '#334155', stroke: '#94a3b8', badge: '#0f172a', symbol: '⛰️', label: 'Mountain' },
  desert: { fill: '#785a3a', stroke: '#d6b48c', badge: '#45321e', symbol: '🏜️', label: 'Desert' },
};

function getHexPoints(cx: number, cy: number, radius = 52.5): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function formatResourceSummary(res: ResourceMap): string {
  const parts: string[] = [];
  for (const r of RESOURCE_TYPES) {
    if (res[r] > 0) parts.push(`+${res[r]} ${RESOURCE_META[r].short}`);
  }
  return parts.length > 0 ? parts.join(', ') : 'none';
}

export const CatanGame: React.FC<GameComponentProps> = ({
  onBackToLobby,
  gameName,
  difficulty = 'Medium',
}) => {
  const aiDifficulty = (difficulty || 'Medium') as AIDifficulty;
  const { playMoveSound, playWinSound, playLoseSound, soundEnabled, toggleSound } =
    useContext(GameAudioContext);
  const { recordMatchResult } = useContext(AuthContext);

  const [initialBoard] = useState<CatanState>(() => createInitialCatanState());
  const [gameState, setGameState] = useState<CatanState>(() => initialBoard);
  const [buildMode, setBuildMode] = useState<BuildMode>('none');
  const [sideTab, setSideTab] = useState<SideTab>('build');

  // Maritime & AI trade selections
  const [bankGive, setBankGive] = useState<ResourceType>('wood');
  const [bankReceive, setBankReceive] = useState<ResourceType>('wheat');
  const [aiOfferRes, setAiOfferRes] = useState<ResourceType>('wood');
  const [aiOfferQty, setAiOfferQty] = useState<1 | 2>(1);
  const [aiRequestRes, setAiRequestRes] = useState<ResourceType>('ore');
  const [tradeFeedback, setTradeFeedback] = useState<string | null>(null);

  // Interactive Dev Card modal/inline pickers
  const [activeDevPicker, setActiveDevPicker] = useState<'year_of_plenty' | 'monopoly' | null>(null);
  const [yopPicks, setYopPicks] = useState<ResourceType[]>(['wheat', 'ore']);
  const [monopolyPick, setMonopolyPick] = useState<ResourceType>('ore');

  // Discard > 7 state
  const [discardSelection, setDiscardSelection] = useState<ResourceMap>(() => emptyResources());

  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearAiTimer = useCallback(() => {
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearAiTimer, [clearAiTimer]);

  const recorder = useMoveRecorder<CatanState>({
    gameId: 'catan',
    gameName,
    initialBoard,
    onGameEnd: (result, moves) => {
      if (result.winner === 'player1') {
        playWinSound();
      } else {
        playLoseSound();
      }
      recordMatchResult({
        gameId: 'catan',
        gameName,
        result: result.winner === 'player1' ? 'win' : 'loss',
        turns: moves.length,
        durationSeconds: result.durationSeconds,
        difficulty: aiDifficulty,
        moveHistorySummary: moves.map((m) => `${m.playerName}: ${m.notation}`),
      });
    },
  });

  const commitState = useCallback(
    (
      next: CatanState,
      actor: 'player1' | 'ai',
      notation: string,
      actionLabel = 'Action'
    ) => {
      setGameState(next);
      const actorName = actor === 'player1' ? 'You' : `AI (${aiDifficulty})`;
      recorder.recordMove({
        player: actor,
        playerName: actorName,
        playerType: actor === 'player1' ? 'human' : 'ai',
        notation,
        action: actionLabel,
        description: next.lastActionSummary || notation,
        boardSnapshot: next,
      });

      if (next.winner && !recorder.isGameOver) {
        recorder.finishGame({
          winner: next.winner === 'player' ? 'player1' : 'ai',
          winnerName: next.winner === 'player' ? 'You' : `AI (${aiDifficulty})`,
          reason:
            next.winner === 'player'
              ? `Reached ${TARGET_VP} Victory Points to conquer Catan!`
              : `AI reached ${TARGET_VP} Victory Points first.`,
        });
      }
    },
    [aiDifficulty, recorder]
  );

  // Run AI Setup Turn (Setup Round 1 & Round 2)
  useEffect(() => {
    if (recorder.isGameOver || recorder.isReviewMode) return;
    if (gameState.phase !== 'setup_p2_settlement' && gameState.phase !== 'setup_p2_road') {
      if (gameState.phase !== 'ai_thinking') return;
    }

    clearAiTimer();
    aiTimerRef.current = setTimeout(() => {
      if (gameState.phase === 'setup_p2_settlement') {
        // AI places its 1st and 2nd settlements in snake order (or one at a time cleanly!)
        const alreadyBuilt = gameState.ai.settlementsBuilt;
        const v1 = chooseAiSetupVertex(gameState, aiDifficulty);
        let afterV1: CatanState = {
          ...gameState,
          buildings: { ...gameState.buildings, [v1]: { owner: 'ai', type: 'settlement' } },
          ai: { ...gameState.ai, settlementsBuilt: alreadyBuilt + 1 },
        };
        if (alreadyBuilt === 1) {
          afterV1 = grantSetupSecondResources(afterV1, v1, 'ai');
        }
        const r1 = chooseAiSetupRoad(afterV1, v1, aiDifficulty);
        const afterR1: CatanState = {
          ...afterV1,
          roads: { ...afterV1.roads, [r1]: 'ai' },
          ai: { ...afterV1.ai, roadsBuilt: afterV1.ai.roadsBuilt + 1 },
        };

        if (alreadyBuilt === 0) {
          // Immediately place AI's 2nd snake-draft settlement + road!
          const v2 = chooseAiSetupVertex(afterR1, aiDifficulty);
          let afterV2: CatanState = {
            ...afterR1,
            buildings: { ...afterR1.buildings, [v2]: { owner: 'ai', type: 'settlement' } },
            ai: { ...afterR1.ai, settlementsBuilt: 2 },
          };
          afterV2 = grantSetupSecondResources(afterV2, v2, 'ai');
          const r2 = chooseAiSetupRoad(afterV2, v2, aiDifficulty);
          const finalSetup: CatanState = {
            ...afterV2,
            roads: { ...afterV2.roads, [r2]: 'ai' },
            ai: { ...afterV2.ai, roadsBuilt: 2 },
            phase: 'setup_p1_settlement',
            turnOwner: 'player',
            setupAnchorVertex: null,
            lastActionSummary:
              'AI placed 2 starting Settlements & Roads. Setup Round 2: Place your 2nd Settlement (collects starting resources!).',
          };
          playMoveSound();
          commitState(finalSetup, 'ai', `Setup S@${v1}, S@${v2}`);
        }
        return;
      }

      if (gameState.phase === 'ai_thinking') {
        // 1. AI rolls 2d6
        const d1 = Math.floor(Math.random() * 6) + 1;
        const d2 = Math.floor(Math.random() * 6) + 1;
        const total = d1 + d2;
        let curr: CatanState = {
          ...gameState,
          lastDice: [d1, d2],
          lastRollTotal: total,
          devCardPlayedThisTurn: false,
          turnOwner: 'ai',
        };

        let rollNote = `Rolled ${total} (${d1}+${d2})`;

        if (total === 7) {
          const pDisc = autoDiscardHalf(curr.player.resources);
          const aDisc = autoDiscardHalf(curr.ai.resources);
          curr = {
            ...curr,
            player: { ...curr.player, resources: pDisc.remaining },
            ai: { ...curr.ai, resources: aDisc.remaining },
          };
          const targetHex = chooseAiRobberHex(curr, aiDifficulty);
          let pRes = curr.player.resources;
          let aRes = curr.ai.resources;
          let stolenStr = '';
          if (hexHasOwnerBuilding(curr, targetHex, 'player')) {
            const sr = stealRandomResource(pRes);
            if (sr.stolen) {
              pRes = sr.updatedVictim;
              aRes = addResources(aRes, { [sr.stolen]: 1 });
              stolenStr = ' & stole 1 card';
            }
          }
          curr = {
            ...curr,
            robberHexId: targetHex,
            player: { ...curr.player, resources: pRes },
            ai: { ...curr.ai, resources: aRes },
          };
          const discParts: string[] = [];
          if (pDisc.discardedCount > 0) discParts.push(`you lost ${pDisc.discardedCount}`);
          if (aDisc.discardedCount > 0) discParts.push(`AI lost ${aDisc.discardedCount}`);
          rollNote += ` · Robber moved${stolenStr}${discParts.length ? ` (${discParts.join(', ')})` : ''}`;
        } else {
          const dist = distributeDiceResources(curr, total);
          curr = dist.nextState;
          const pGainStr = formatResourceSummary(dist.playerGained);
          if (pGainStr !== 'none') {
            rollNote += ` · You got ${pGainStr}`;
          }
        }

        // 2. AI builds, plays dev cards, trades
        const { nextState: afterAi, actionsTaken } = runAiTurnActions(curr, aiDifficulty);
        playMoveSound();

        if (afterAi.winner) {
          commitState(
            {
              ...afterAi,
              lastActionSummary: `${rollNote}. ${actionsTaken.join(', ')}. AI won the island!`,
            },
            'ai',
            `${rollNote}; ${actionsTaken.join('; ') || 'End Turn'}`
          );
          return;
        }

        const nextTurnState: CatanState = {
          ...afterAi,
          phase: 'need_roll',
          turnOwner: 'player',
          devCardPlayedThisTurn: false,
          player: {
            ...afterAi.player,
            devCards: [...afterAi.player.devCards, ...afterAi.player.newDevCards],
            newDevCards: [],
          },
          lastActionSummary: `${rollNote}${actionsTaken.length ? ` · ${actionsTaken.join(', ')}` : ''}. Your turn — Roll the dice!`,
        };
        commitState(
          nextTurnState,
          'ai',
          `${rollNote}${actionsTaken.length ? ` | ${actionsTaken.join(', ')}` : ' | Passed'}`
        );
      }
    }, 680);

    return clearAiTimer;
  }, [gameState, difficulty, recorder.isGameOver, recorder.isReviewMode, clearAiTimer, playMoveSound, commitState]);

  const handleRestart = useCallback(() => {
    clearAiTimer();
    const fresh = createInitialCatanState();
    setGameState(fresh);
    setBuildMode('none');
    setActiveDevPicker(null);
    setTradeFeedback(null);
    setDiscardSelection(emptyResources());
    recorder.resetGame(fresh);
  }, [clearAiTimer, recorder]);

  // ============================================================
  // PLAYER INTERACTIONS
  // ============================================================

  const handleVertexClick = (vertexId: number) => {
    if (recorder.isGameOver || recorder.isReviewMode) return;

    // Setup Settlement placement
    if (gameState.phase === 'setup_p1_settlement') {
      const valid = getValidSetupSettlementVertices(gameState);
      if (!valid.includes(vertexId)) return;

      const isSecond = gameState.player.settlementsBuilt === 1;
      let next: CatanState = {
        ...gameState,
        buildings: { ...gameState.buildings, [vertexId]: { owner: 'player', type: 'settlement' } },
        player: {
          ...gameState.player,
          settlementsBuilt: gameState.player.settlementsBuilt + 1,
        },
        phase: 'setup_p1_road',
        setupAnchorVertex: vertexId,
        lastActionSummary: isSecond
          ? '2nd Settlement placed! Starting resources collected. Place a connected Road.'
          : '1st Settlement placed! Now click a glowing edge next to it to build a Road.',
      };
      if (isSecond) {
        next = grantSetupSecondResources(next, vertexId, 'player');
      }
      playMoveSound();
      commitState(next, 'player1', `Setup Settlement @V${vertexId}`);
      return;
    }

    if (gameState.phase !== 'action') return;

    // Build Settlement
    if (buildMode === 'settlement') {
      const valid = getValidSettlementVertices(gameState, 'player');
      if (!valid.includes(vertexId) || !canAfford(gameState.player.resources, BUILD_COSTS.settlement)) {
        return;
      }
      const next = updateBonusesAndWinner({
        ...gameState,
        buildings: { ...gameState.buildings, [vertexId]: { owner: 'player', type: 'settlement' } },
        player: {
          ...gameState.player,
          resources: deductCost(gameState.player.resources, BUILD_COSTS.settlement),
          settlementsBuilt: gameState.player.settlementsBuilt + 1,
        },
        lastActionSummary: 'Built a new Settlement (+1 VP)!',
      });
      setBuildMode('none');
      playMoveSound();
      commitState(next, 'player1', `Built Settlement @V${vertexId}`);
      return;
    }

    // Upgrade to City
    if (buildMode === 'city') {
      const valid = getValidCityVertices(gameState, 'player');
      if (!valid.includes(vertexId) || !canAfford(gameState.player.resources, BUILD_COSTS.city)) {
        return;
      }
      const next = updateBonusesAndWinner({
        ...gameState,
        buildings: { ...gameState.buildings, [vertexId]: { owner: 'player', type: 'city' } },
        player: {
          ...gameState.player,
          resources: deductCost(gameState.player.resources, BUILD_COSTS.city),
          settlementsBuilt: gameState.player.settlementsBuilt - 1,
          citiesBuilt: gameState.player.citiesBuilt + 1,
        },
        lastActionSummary: 'Upgraded Settlement to City (+1 VP, 2× resource yield)!',
      });
      setBuildMode('none');
      playMoveSound();
      commitState(next, 'player1', `Upgraded City @V${vertexId}`);
    }
  };

  const handleEdgeClick = (edgeId: number) => {
    if (recorder.isGameOver || recorder.isReviewMode) return;

    // Setup Road placement
    if (gameState.phase === 'setup_p1_road' && gameState.setupAnchorVertex !== null) {
      const valid = getValidSetupRoadEdges(gameState, gameState.setupAnchorVertex);
      if (!valid.includes(edgeId)) return;

      const isFirstRound = gameState.ai.settlementsBuilt === 0;
      const next: CatanState = {
        ...gameState,
        roads: { ...gameState.roads, [edgeId]: 'player' },
        player: { ...gameState.player, roadsBuilt: gameState.player.roadsBuilt + 1 },
        setupAnchorVertex: null,
        phase: isFirstRound ? 'setup_p2_settlement' : 'need_roll',
        turnOwner: isFirstRound ? 'ai' : 'player',
        lastActionSummary: isFirstRound
          ? 'Setup Road built! AI is placing its starting settlements...'
          : 'Setup complete! Roll the dice to start Turn 1.',
      };
      playMoveSound();
      commitState(next, 'player1', `Setup Road @E${edgeId}`);
      return;
    }

    // Road Building Dev Card (2 free roads)
    if (gameState.phase === 'road_building_1' || gameState.phase === 'road_building_2') {
      const valid = getValidRoadEdges(gameState, 'player');
      if (!valid.includes(edgeId)) return;

      const hasMoreAfter =
        gameState.phase === 'road_building_1' &&
        getValidRoadEdges(
          {
            ...gameState,
            roads: { ...gameState.roads, [edgeId]: 'player' },
            player: { ...gameState.player, roadsBuilt: gameState.player.roadsBuilt + 1 },
          },
          'player'
        ).length > 0;

      const next = updateBonusesAndWinner({
        ...gameState,
        roads: { ...gameState.roads, [edgeId]: 'player' },
        player: { ...gameState.player, roadsBuilt: gameState.player.roadsBuilt + 1 },
        phase: hasMoreAfter ? 'road_building_2' : 'action',
        lastActionSummary: hasMoreAfter
          ? 'Placed 1st free Road! Choose 1 more edge for your 2nd free Road.'
          : 'Road Building complete!',
      });
      playMoveSound();
      commitState(next, 'player1', `Free Road @E${edgeId}`);
      return;
    }

    if (gameState.phase !== 'action' || buildMode !== 'road') return;
    const valid = getValidRoadEdges(gameState, 'player');
    if (!valid.includes(edgeId) || !canAfford(gameState.player.resources, BUILD_COSTS.road)) return;

    const next = updateBonusesAndWinner({
      ...gameState,
      roads: { ...gameState.roads, [edgeId]: 'player' },
      player: {
        ...gameState.player,
        resources: deductCost(gameState.player.resources, BUILD_COSTS.road),
        roadsBuilt: gameState.player.roadsBuilt + 1,
      },
      lastActionSummary: 'Built a new Road!',
    });
    setBuildMode('none');
    playMoveSound();
    commitState(next, 'player1', `Built Road @E${edgeId}`);
  };

  const handleHexClick = (hexId: number) => {
    if (recorder.isGameOver || recorder.isReviewMode) return;
    if (gameState.phase !== 'move_robber' || hexId === gameState.robberHexId) return;

    let aiRes = gameState.ai.resources;
    let pRes = gameState.player.resources;
    let stealNote = 'No AI building bordered that hex.';

    if (hexHasOwnerBuilding(gameState, hexId, 'ai')) {
      const sr = stealRandomResource(aiRes);
      if (sr.stolen) {
        aiRes = sr.updatedVictim;
        pRes = addResources(pRes, { [sr.stolen]: 1 });
        stealNote = `Stole 1 ${RESOURCE_META[sr.stolen].short} from AI!`;
      } else {
        stealNote = 'AI had 0 cards to steal.';
      }
    }

    const next = updateBonusesAndWinner({
      ...gameState,
      robberHexId: hexId,
      robberReason: null,
      phase: 'action',
      player: { ...gameState.player, resources: pRes },
      ai: { ...gameState.ai, resources: aiRes },
      lastActionSummary: `Moved Robber to ${TERRAIN_STYLE[gameState.hexes[hexId].terrain].label}. ${stealNote}`,
    });
    playMoveSound();
    commitState(next, 'player1', `Moved Robber @H${hexId} (${stealNote})`);
  };

  const handleRollDice = () => {
    if (gameState.phase !== 'need_roll' || recorder.isGameOver || recorder.isReviewMode) return;

    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;
    playMoveSound();

    if (total === 7) {
      const pCount = totalResourceCount(gameState.player.resources);
      const aDisc = autoDiscardHalf(gameState.ai.resources);
      const needPlayerDiscard = pCount > 7 ? Math.floor(pCount / 2) : 0;

      if (needPlayerDiscard > 0) {
        setDiscardSelection(emptyResources());
      }

      const next: CatanState = {
        ...gameState,
        lastDice: [d1, d2],
        lastRollTotal: 7,
        discardRequired: needPlayerDiscard,
        robberReason: 'roll7',
        phase: needPlayerDiscard > 0 ? 'discard_excess' : 'move_robber',
        ai: { ...gameState.ai, resources: aDisc.remaining },
        lastActionSummary:
          needPlayerDiscard > 0
            ? `Rolled 7! You have ${pCount} cards — select ${needPlayerDiscard} cards to discard, then move the Robber.`
            : `Rolled 7!${aDisc.discardedCount ? ` AI discarded ${aDisc.discardedCount} cards.` : ''} Click any other hex to move the Robber!`,
      };
      commitState(next, 'player1', `Rolled 7 (${d1}+${d2})`);
      return;
    }

    const { nextState, playerGained, aiGained } = distributeDiceResources(
      { ...gameState, lastDice: [d1, d2], lastRollTotal: total },
      total
    );
    const pGainStr = formatResourceSummary(playerGained);
    const aGainStr = formatResourceSummary(aiGained);
    const next: CatanState = {
      ...nextState,
      phase: 'action',
      lastActionSummary: `Rolled ${total} (${d1}+${d2})! You gained: ${pGainStr}${aGainStr !== 'none' ? ` · AI gained: ${aGainStr}` : ''}.`,
    };
    commitState(next, 'player1', `Rolled ${total} (${d1}+${d2}) -> ${pGainStr}`);
  };

  const handleConfirmDiscard = () => {
    if (gameState.phase !== 'discard_excess') return;
    if (totalResourceCount(discardSelection) !== gameState.discardRequired) return;

    const next: CatanState = {
      ...gameState,
      player: {
        ...gameState.player,
        resources: deductCost(gameState.player.resources, discardSelection),
      },
      discardRequired: 0,
      phase: 'move_robber',
      lastActionSummary: 'Cards discarded! Now click any other hex to move the Robber and steal 1 card.',
    };
    setDiscardSelection(emptyResources());
    playMoveSound();
    commitState(next, 'player1', `Discarded ${gameState.discardRequired} cards`);
  };

  const handleBuyDevCard = () => {
    if (
      gameState.phase !== 'action' ||
      gameState.devDeck.length === 0 ||
      !canAfford(gameState.player.resources, BUILD_COSTS.dev_card)
    ) {
      return;
    }
    const [drawn, ...restDeck] = gameState.devDeck;
    const isVp = drawn === 'vp';
    const next = updateBonusesAndWinner({
      ...gameState,
      devDeck: restDeck,
      player: {
        ...gameState.player,
        resources: deductCost(gameState.player.resources, BUILD_COSTS.dev_card),
        vpCards: gameState.player.vpCards + (isVp ? 1 : 0),
        newDevCards: isVp ? gameState.player.newDevCards : [...gameState.player.newDevCards, drawn],
      },
      lastActionSummary: isVp
        ? `Drew a Victory Point Card (+1 VP)!`
        : `Bought a ${DEV_CARD_META[drawn].name} Development Card (playable next turn).`,
    });
    setBuildMode('none');
    playMoveSound();
    commitState(next, 'player1', `Bought Dev Card (${DEV_CARD_META[drawn].name})`);
  };

  const handlePlayDevCard = (card: DevCardType) => {
    if (gameState.phase !== 'action' || gameState.devCardPlayedThisTurn) return;
    const idx = gameState.player.devCards.indexOf(card);
    if (idx === -1) return;

    if (card === 'year_of_plenty') {
      setActiveDevPicker('year_of_plenty');
      return;
    }
    if (card === 'monopoly') {
      setActiveDevPicker('monopoly');
      return;
    }

    const nextCards = [...gameState.player.devCards];
    nextCards.splice(idx, 1);

    if (card === 'knight') {
      const next = updateBonusesAndWinner({
        ...gameState,
        robberReason: 'knight',
        phase: 'move_robber',
        devCardPlayedThisTurn: true,
        player: {
          ...gameState.player,
          devCards: nextCards,
          knightsPlayed: gameState.player.knightsPlayed + 1,
        },
        lastActionSummary: 'Played Knight! Move the Robber to another hex to block and steal 1 card.',
      });
      setBuildMode('none');
      playMoveSound();
      commitState(next, 'player1', 'Played Knight');
      return;
    }

    if (card === 'road_building') {
      const validRoads = getValidRoadEdges(gameState, 'player');
      if (validRoads.length === 0) return;
      const next: CatanState = {
        ...gameState,
        phase: 'road_building_1',
        devCardPlayedThisTurn: true,
        player: { ...gameState.player, devCards: nextCards },
        lastActionSummary: 'Played Road Building! Click 2 glowing road edges to place free Roads.',
      };
      setBuildMode('none');
      playMoveSound();
      commitState(next, 'player1', 'Played Road Building');
    }
  };

  const handleConfirmYearOfPlenty = () => {
    if (activeDevPicker !== 'year_of_plenty' || yopPicks.length !== 2) return;
    const idx = gameState.player.devCards.indexOf('year_of_plenty');
    if (idx === -1) return;
    const nextCards = [...gameState.player.devCards];
    nextCards.splice(idx, 1);

    const delta = emptyResources();
    delta[yopPicks[0]] += 1;
    delta[yopPicks[1]] += 1;

    const next: CatanState = {
      ...gameState,
      devCardPlayedThisTurn: true,
      player: {
        ...gameState.player,
        devCards: nextCards,
        resources: addResources(gameState.player.resources, delta),
      },
      lastActionSummary: `Year of Plenty: Collected +1 ${RESOURCE_META[yopPicks[0]].short} & +1 ${RESOURCE_META[yopPicks[1]].short}!`,
    };
    setActiveDevPicker(null);
    playMoveSound();
    commitState(next, 'player1', `Year of Plenty (+${yopPicks[0]}, +${yopPicks[1]})`);
  };

  const handleConfirmMonopoly = () => {
    if (activeDevPicker !== 'monopoly') return;
    const idx = gameState.player.devCards.indexOf('monopoly');
    if (idx === -1) return;
    const nextCards = [...gameState.player.devCards];
    nextCards.splice(idx, 1);

    const stolenAmt = gameState.ai.resources[monopolyPick] || 0;
    const next: CatanState = {
      ...gameState,
      devCardPlayedThisTurn: true,
      player: {
        ...gameState.player,
        devCards: nextCards,
        resources: addResources(gameState.player.resources, { [monopolyPick]: stolenAmt }),
      },
      ai: {
        ...gameState.ai,
        resources: { ...gameState.ai.resources, [monopolyPick]: 0 },
      },
      lastActionSummary: `Monopoly on ${RESOURCE_META[monopolyPick].short}: Claimed ${stolenAmt} card${stolenAmt === 1 ? '' : 's'} from AI!`,
    };
    setActiveDevPicker(null);
    playMoveSound();
    commitState(next, 'player1', `Monopoly on ${monopolyPick} (+${stolenAmt})`);
  };

  const handleBankTrade = () => {
    if (gameState.phase !== 'action' || bankGive === bankReceive) return;
    const ratio = getBestTradeRatio(gameState, 'player', bankGive);
    if (gameState.player.resources[bankGive] < ratio) return;

    const next: CatanState = {
      ...gameState,
      player: {
        ...gameState.player,
        resources: addResources(
          deductCost(gameState.player.resources, { [bankGive]: ratio }),
          { [bankReceive]: 1 }
        ),
      },
      lastActionSummary: `Maritime Trade (${ratio}:1): Exchanged ${ratio} ${RESOURCE_META[bankGive].short} for 1 ${RESOURCE_META[bankReceive].short}.`,
    };
    setTradeFeedback(null);
    playMoveSound();
    commitState(next, 'player1', `Bank Trade ${ratio} ${bankGive} -> 1 ${bankReceive}`);
  };

  const handleProposeAiTrade = () => {
    if (gameState.phase !== 'action' || aiOfferRes === aiRequestRes) return;
    if (gameState.player.resources[aiOfferRes] < aiOfferQty) return;
    if (gameState.ai.resources[aiRequestRes] < 1) {
      setTradeFeedback(`AI doesn't hold any ${RESOURCE_META[aiRequestRes].short} right now.`);
      return;
    }

    // AI evaluates trade value
    const aiNeedsOffered = gameState.ai.resources[aiOfferRes] === 0;
    const aiSurplusRequested = gameState.ai.resources[aiRequestRes] >= 2;
    const playerVp = computeVictoryPoints(gameState, 'player', false);
    const generous =
      aiOfferQty >= 2 ||
      (difficulty === 'Easy' && (aiSurplusRequested || aiNeedsOffered)) ||
      (difficulty === 'Medium' && aiSurplusRequested && aiNeedsOffered && playerVp < 8) ||
      ((difficulty === 'Hard' || difficulty === 'Impossible') &&
        aiSurplusRequested &&
        aiNeedsOffered &&
        playerVp < 7);

    if (!generous) {
      setTradeFeedback(
        aiOfferQty === 1
          ? `AI declined 1-for-1 (${RESOURCE_META[aiRequestRes].short} is valuable). Try offering 2 ${RESOURCE_META[aiOfferRes].short}.`
          : `AI declined the offer.`
      );
      return;
    }

    const next: CatanState = {
      ...gameState,
      player: {
        ...gameState.player,
        resources: addResources(
          deductCost(gameState.player.resources, { [aiOfferRes]: aiOfferQty }),
          { [aiRequestRes]: 1 }
        ),
      },
      ai: {
        ...gameState.ai,
        resources: addResources(
          deductCost(gameState.ai.resources, { [aiRequestRes]: 1 }),
          { [aiOfferRes]: aiOfferQty }
        ),
      },
      lastActionSummary: `AI accepted trade: You gave ${aiOfferQty} ${RESOURCE_META[aiOfferRes].short} for 1 ${RESOURCE_META[aiRequestRes].short}.`,
    };
    setTradeFeedback(`Trade accepted! Received +1 ${RESOURCE_META[aiRequestRes].short}.`);
    playMoveSound();
    commitState(next, 'player1', `Traded ${aiOfferQty} ${aiOfferRes} with AI for 1 ${aiRequestRes}`);
  };

  const handleEndTurn = () => {
    if (gameState.phase !== 'action' || recorder.isGameOver || recorder.isReviewMode) return;
    setBuildMode('none');
    setActiveDevPicker(null);
    setTradeFeedback(null);
    const next: CatanState = {
      ...gameState,
      phase: 'ai_thinking',
      turnOwner: 'ai',
      lastActionSummary: 'AI Settler is rolling the dice and planning moves...',
    };
    commitState(next, 'player1', 'Ended Turn');
  };

  // ============================================================
  // RENDER DERIVATIVES
  // ============================================================

  const displayState = recorder.isReviewMode
    ? recorder.activeSnapshot || gameState
    : gameState;

  const isPlayerSetup =
    displayState.phase === 'setup_p1_settlement' || displayState.phase === 'setup_p1_road';
  const isAiTurn =
    displayState.phase === 'ai_thinking' ||
    displayState.phase === 'setup_p2_settlement' ||
    displayState.phase === 'setup_p2_road';

  const validSettlementTargets = new Set<number>(
    recorder.isReviewMode
      ? []
      : displayState.phase === 'setup_p1_settlement'
      ? getValidSetupSettlementVertices(displayState)
      : displayState.phase === 'action' && buildMode === 'settlement'
      ? getValidSettlementVertices(displayState, 'player')
      : []
  );

  const validCityTargets = new Set<number>(
    !recorder.isReviewMode && displayState.phase === 'action' && buildMode === 'city'
      ? getValidCityVertices(displayState, 'player')
      : []
  );

  const validRoadTargets = new Set<number>(
    recorder.isReviewMode
      ? []
      : displayState.phase === 'setup_p1_road' && displayState.setupAnchorVertex !== null
      ? getValidSetupRoadEdges(displayState, displayState.setupAnchorVertex)
      : displayState.phase === 'road_building_1' || displayState.phase === 'road_building_2'
      ? getValidRoadEdges(displayState, 'player')
      : displayState.phase === 'action' && buildMode === 'road'
      ? getValidRoadEdges(displayState, 'player')
      : []
  );

  const playerVp = computeVictoryPoints(displayState, 'player', true);
  const aiVisibleVp = computeVictoryPoints(displayState, 'ai', false);
  const playerPorts = getPlayerPorts(displayState, 'player');
  const bankRatio = getBestTradeRatio(displayState, 'player', bankGive);

  const canBuildRoad =
    displayState.phase === 'action' &&
    canAfford(displayState.player.resources, BUILD_COSTS.road) &&
    getValidRoadEdges(displayState, 'player').length > 0;
  const canBuildSettlement =
    displayState.phase === 'action' &&
    canAfford(displayState.player.resources, BUILD_COSTS.settlement) &&
    getValidSettlementVertices(displayState, 'player').length > 0;
  const canBuildCity =
    displayState.phase === 'action' &&
    canAfford(displayState.player.resources, BUILD_COSTS.city) &&
    getValidCityVertices(displayState, 'player').length > 0;
  const canBuyDev =
    displayState.phase === 'action' &&
    displayState.devDeck.length > 0 &&
    canAfford(displayState.player.resources, BUILD_COSTS.dev_card);

  const groupedPlayableDevs = (['knight', 'road_building', 'year_of_plenty', 'monopoly'] as DevCardType[]).map(
    (type) => ({
      type,
      readyCount: displayState.player.devCards.filter((c) => c === type).length,
      freshCount: displayState.player.newDevCards.filter((c) => c === type).length,
    })
  );

  return (
    <BaseGameContainer
      gameName={gameName}
      gameCategory="Strategy · Island Builder"
      onBackToLobby={onBackToLobby}
      recorder={recorder}
      onRestartGame={handleRestart}
      soundEnabled={soundEnabled}
      onToggleSound={toggleSound}
      statusMessage={displayState.lastActionSummary}
      isAiTurn={isAiTurn}
      difficulty={difficulty}
    >
      <div className="w-full flex flex-col gap-4">
        {/* Top Scoreboard & Dice Control Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Player Score Card */}
          <div className="bg-[var(--theme-surface-card)] border border-cyan-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider">You (Cyan)</span>
                {displayState.longestRoadOwner === 'player' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Road +2
                  </span>
                )}
                {displayState.largestArmyOwner === 'player' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40">
                    Army +2
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--theme-text-secondary)] mt-1 font-mono tabular-nums flex flex-wrap gap-x-2.5">
                <span>Roads: {displayState.longestRoadLength.player}</span>
                <span>Knights: {displayState.player.knightsPlayed}</span>
                {playerPorts.size > 0 && (
                  <span className="text-cyan-400">Ports: {Array.from(playerPorts).join(', ')}</span>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-2xl font-black text-cyan-400 font-mono tabular-nums leading-none block">
                {playerVp}
                <span className="text-xs text-[var(--theme-text-secondary)] font-semibold">/{TARGET_VP}</span>
              </span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--theme-text-secondary)]">
                Victory Pts
              </span>
            </div>
          </div>

          {/* Center Dice & Turn CTA */}
          <div className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-700 flex items-center justify-center font-mono font-black text-base text-white tabular-nums shadow-inner">
                  {displayState.lastDice ? displayState.lastDice[0] : '–'}
                </div>
                <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-700 flex items-center justify-center font-mono font-black text-base text-white tabular-nums shadow-inner">
                  {displayState.lastDice ? displayState.lastDice[1] : '–'}
                </div>
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-[var(--theme-text-secondary)] block">
                  {displayState.lastRollTotal ? `Last Roll: ${displayState.lastRollTotal}` : 'Dice Tray'}
                </span>
                <span className="text-xs font-semibold text-[var(--theme-text-primary)] block truncate">
                  {isPlayerSetup
                    ? 'Setup Draft'
                    : displayState.phase === 'need_roll'
                    ? 'Roll to Produce'
                    : displayState.phase === 'move_robber'
                    ? 'Place Robber'
                    : displayState.phase === 'action'
                    ? 'Build / Trade'
                    : isAiTurn
                    ? 'AI Turn...'
                    : 'Match Complete'}
                </span>
              </div>
            </div>

            {!recorder.isReviewMode && !recorder.isGameOver && (
              <>
                {displayState.phase === 'need_roll' && (
                  <button
                    type="button"
                    onClick={handleRollDice}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Dices className="w-4 h-4" />
                    <span>Roll Dice</span>
                  </button>
                )}
                {displayState.phase === 'action' && (
                  <button
                    type="button"
                    onClick={handleEndTurn}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    End Turn →
                  </button>
                )}
              </>
            )}
          </div>

          {/* AI Score Card */}
          <div className="bg-[var(--theme-surface-card)] border border-rose-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-rose-300 uppercase tracking-wider">
                  AI ({difficulty})
                </span>
                {displayState.longestRoadOwner === 'ai' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Road +2
                  </span>
                )}
                {displayState.largestArmyOwner === 'ai' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40">
                    Army +2
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--theme-text-secondary)] mt-1 font-mono tabular-nums flex flex-wrap gap-x-2.5">
                <span>Cards: {totalResourceCount(displayState.ai.resources)}</span>
                <span>Roads: {displayState.longestRoadLength.ai}</span>
                <span>Knights: {displayState.ai.knightsPlayed}</span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-2xl font-black text-rose-400 font-mono tabular-nums leading-none block">
                {displayState.winner ? computeVictoryPoints(displayState, 'ai', true) : aiVisibleVp}
                <span className="text-xs text-[var(--theme-text-secondary)] font-semibold">/{TARGET_VP}</span>
              </span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--theme-text-secondary)]">
                {displayState.winner ? 'Final VP' : 'Visible VP'}
              </span>
            </div>
          </div>
        </div>

        {/* Main Island + Command Sidebar Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
          {/* Left: Hex Island SVG Board + Resource Hand */}
          <div className="flex flex-col gap-3">
            <div className="relative rounded-3xl overflow-hidden border border-slate-700/80 bg-gradient-to-b from-[#0b233f] via-[#091c34] to-[#061326] shadow-2xl">
              <svg
                viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
                className="w-full h-auto block select-none"
                role="img"
                aria-label="Catan Hex Island Board"
              >
                <defs>
                  <radialGradient id="oceanGlow" cx="50%" cy="50%" r="55%">
                    <stop offset="0%" stopColor="#164e63" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#040d1a" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx={BOARD_WIDTH / 2} cy={BOARD_HEIGHT / 2} r="250" fill="url(#oceanGlow)" />

                {/* Coastal Port Dock Connectors & Badges */}
                {displayState.ports.map((port) => {
                  const v1 = displayState.vertices[port.v1];
                  const v2 = displayState.vertices[port.v2];
                  const isOwnedByPlayer =
                    displayState.buildings[v1.id]?.owner === 'player' ||
                    displayState.buildings[v2.id]?.owner === 'player';
                  const portLabel =
                    port.type === '3:1' ? '3:1' : `2:1 ${RESOURCE_META[port.type].emoji}`;
                  return (
                    <g key={`port-${port.edgeId}`}>
                      <line
                        x1={v1.x}
                        y1={v1.y}
                        x2={port.x}
                        y2={port.y}
                        stroke={isOwnedByPlayer ? '#22d3ee' : '#64748b'}
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                      <line
                        x1={v2.x}
                        y1={v2.y}
                        x2={port.x}
                        y2={port.y}
                        stroke={isOwnedByPlayer ? '#22d3ee' : '#64748b'}
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                      <rect
                        x={port.x - 20}
                        y={port.y - 11}
                        width="40"
                        height="22"
                        rx="6"
                        fill={isOwnedByPlayer ? '#083344' : '#0f172a'}
                        stroke={isOwnedByPlayer ? '#22d3ee' : '#475569'}
                        strokeWidth="1.4"
                      />
                      <text
                        x={port.x}
                        y={port.y + 3.5}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={isOwnedByPlayer ? '#67e8f9' : '#cbd5e1'}
                      >
                        {portLabel}
                      </text>
                    </g>
                  );
                })}

                {/* 19 Hex Terrain Tiles */}
                {displayState.hexes.map((hex) => {
                  const st = TERRAIN_STYLE[hex.terrain];
                  const isRobberHere = displayState.robberHexId === hex.id;
                  const isProduced =
                    displayState.lastRollTotal !== null &&
                    hex.numberToken === displayState.lastRollTotal &&
                    !isRobberHere;
                  const canMoveRobberHere =
                    !recorder.isReviewMode &&
                    displayState.phase === 'move_robber' &&
                    !isRobberHere;
                  const isHot = hex.numberToken === 6 || hex.numberToken === 8;

                  return (
                    <g
                      key={`hex-${hex.id}`}
                      onClick={() => canMoveRobberHere && handleHexClick(hex.id)}
                      className={canMoveRobberHere ? 'cursor-pointer' : undefined}
                    >
                      <polygon
                        points={getHexPoints(hex.cx, hex.cy)}
                        fill={st.fill}
                        stroke={
                          isProduced
                            ? '#fde047'
                            : canMoveRobberHere
                            ? '#f59e0b'
                            : st.stroke
                        }
                        strokeWidth={isProduced ? '3' : canMoveRobberHere ? '2.5' : '1.6'}
                        strokeOpacity={isProduced || canMoveRobberHere ? 1 : 0.7}
                      />

                      {/* Terrain icon subtly above token */}
                      <text
                        x={hex.cx}
                        y={hex.cy - 18}
                        textAnchor="middle"
                        fontSize="16"
                      >
                        {st.symbol}
                      </text>

                      {/* Number Token */}
                      {hex.numberToken !== null && (
                        <g transform={`translate(${hex.cx}, ${hex.cy + 10})`}>
                          <circle
                            r="16"
                            fill="#fef3c7"
                            stroke={isRobberHere ? '#ef4444' : isProduced ? '#eab308' : '#78350f'}
                            strokeWidth={isProduced ? '2.5' : '1.5'}
                          />
                          <text
                            y="2"
                            textAnchor="middle"
                            fontSize="13"
                            fontWeight="800"
                            fill={isHot ? '#dc2626' : '#1e293b'}
                          >
                            {hex.numberToken}
                          </text>
                          <text
                            y="11"
                            textAnchor="middle"
                            fontSize="7"
                            fontWeight="800"
                            fill={isHot ? '#dc2626' : '#475569'}
                            letterSpacing="0.5"
                          >
                            {'•'.repeat(hex.pips)}
                          </text>
                        </g>
                      )}

                      {/* Robber Figure */}
                      {isRobberHere && (
                        <g transform={`translate(${hex.cx + 22}, ${hex.cy - 14})`}>
                          <circle r="12" fill="#090d16" stroke="#f87171" strokeWidth="2" />
                          <text y="4" textAnchor="middle" fontSize="13">
                            🥷
                          </text>
                        </g>
                      )}

                      {/* Robber Placement Target Ring */}
                      {canMoveRobberHere && (
                        <circle
                          cx={hex.cx}
                          cy={hex.cy}
                          r="22"
                          fill="#f59e0b"
                          fillOpacity="0.18"
                          stroke="#fbbf24"
                          strokeWidth="2"
                          strokeDasharray="4 3"
                        />
                      )}
                    </g>
                  );
                })}

                {/* Roads & Interactive Road Edges */}
                {displayState.edges.map((edge) => {
                  const v1 = displayState.vertices[edge.v1];
                  const v2 = displayState.vertices[edge.v2];
                  const roadOwner = displayState.roads[edge.id];
                  const isTarget = validRoadTargets.has(edge.id);

                  if (!roadOwner && !isTarget) return null;

                  return (
                    <g
                      key={`edge-${edge.id}`}
                      onClick={() => isTarget && handleEdgeClick(edge.id)}
                      className={isTarget ? 'cursor-pointer' : undefined}
                    >
                      {roadOwner && (
                        <>
                          <line
                            x1={v1.x}
                            y1={v1.y}
                            x2={v2.x}
                            y2={v2.y}
                            stroke="#020617"
                            strokeWidth="9"
                            strokeLinecap="round"
                          />
                          <line
                            x1={v1.x}
                            y1={v1.y}
                            x2={v2.x}
                            y2={v2.y}
                            stroke={roadOwner === 'player' ? '#22d3ee' : '#fb7185'}
                            strokeWidth="5"
                            strokeLinecap="round"
                          />
                        </>
                      )}

                      {isTarget && (
                        <>
                          <line
                            x1={v1.x}
                            y1={v1.y}
                            x2={v2.x}
                            y2={v2.y}
                            stroke="transparent"
                            strokeWidth="16"
                            strokeLinecap="round"
                          />
                          <line
                            x1={v1.x}
                            y1={v1.y}
                            x2={v2.x}
                            y2={v2.y}
                            stroke="#fde047"
                            strokeWidth="5"
                            strokeDasharray="4 4"
                            strokeLinecap="round"
                          />
                        </>
                      )}
                    </g>
                  );
                })}

                {/* Settlements, Cities & Interactive Vertex Nodes */}
                {displayState.vertices.map((v) => {
                  const piece = displayState.buildings[v.id];
                  const isSettleTarget = validSettlementTargets.has(v.id);
                  const isCityTarget = validCityTargets.has(v.id);

                  if (!piece && !isSettleTarget && !isCityTarget) return null;

                  const colorFill = piece?.owner === 'player' ? '#06b6d4' : '#f43f5e';
                  const colorStroke = piece?.owner === 'player' ? '#cffafe' : '#ffe4e6';

                  return (
                    <g
                      key={`v-${v.id}`}
                      transform={`translate(${v.x}, ${v.y})`}
                      onClick={() => (isSettleTarget || isCityTarget) && handleVertexClick(v.id)}
                      className={isSettleTarget || isCityTarget ? 'cursor-pointer' : undefined}
                    >
                      {piece?.type === 'settlement' && (
                        <polygon
                          points="0,-10 9,-2 9,8 -9,8 -9,-2"
                          fill={colorFill}
                          stroke={isCityTarget ? '#fde047' : colorStroke}
                          strokeWidth={isCityTarget ? '3' : '2'}
                        />
                      )}

                      {piece?.type === 'city' && (
                        <g>
                          <polygon
                            points="-11,9 -11,-4 -3,-4 -3,-11 4,-11 4,-4 11,-4 11,9"
                            fill={colorFill}
                            stroke={colorStroke}
                            strokeWidth="2.2"
                          />
                          <circle cx="0.5" cy="2.5" r="2.2" fill="#fde047" />
                        </g>
                      )}

                      {isSettleTarget && (
                        <g>
                          <circle r="13" fill="transparent" />
                          <circle
                            r="8.5"
                            fill="#06b6d4"
                            fillOpacity="0.3"
                            stroke="#fde047"
                            strokeWidth="2.2"
                          />
                        </g>
                      )}

                      {isCityTarget && (
                        <circle
                          r="14"
                          fill="#fde047"
                          fillOpacity="0.22"
                          stroke="#fde047"
                          strokeWidth="2"
                          strokeDasharray="3 2"
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Discard >7 Interactive Overlay */}
              {displayState.phase === 'discard_excess' && !recorder.isReviewMode && (
                <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 z-20">
                  <div className="bg-[var(--theme-surface-card)] border border-amber-500/50 rounded-2xl p-5 max-w-md w-full shadow-2xl flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-amber-300">
                        Robber Rolled (7) — Discard {displayState.discardRequired} Cards
                      </h3>
                      <span className="text-xs font-mono font-bold text-white tabular-nums">
                        {totalResourceCount(discardSelection)} / {displayState.discardRequired}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--theme-text-secondary)]">
                      You hold more than 7 cards. Choose half to discard before relocating the Robber.
                    </p>
                    <div className="grid grid-cols-5 gap-2">
                      {RESOURCE_TYPES.map((r) => {
                        const held = displayState.player.resources[r];
                        const chosen = discardSelection[r];
                        const remainingNeed =
                          displayState.discardRequired - totalResourceCount(discardSelection);
                        return (
                          <div
                            key={r}
                            className="bg-slate-900/90 border border-slate-700 rounded-xl p-2 flex flex-col items-center gap-1.5"
                          >
                            <span className="text-lg">{RESOURCE_META[r].emoji}</span>
                            <span className="text-[10px] font-semibold text-slate-300">
                              {RESOURCE_META[r].short} ({held})
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={chosen <= 0}
                                onClick={() =>
                                  setDiscardSelection((p) => ({ ...p, [r]: Math.max(0, p[r] - 1) }))
                                }
                                className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white text-xs font-bold cursor-pointer"
                              >
                                -
                              </button>
                              <span className="text-xs font-mono font-bold text-amber-300 w-4 text-center tabular-nums">
                                {chosen}
                              </span>
                              <button
                                type="button"
                                disabled={chosen >= held || remainingNeed <= 0}
                                onClick={() =>
                                  setDiscardSelection((p) => ({ ...p, [r]: p[r] + 1 }))
                                }
                                className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white text-xs font-bold cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={totalResourceCount(discardSelection) !== displayState.discardRequired}
                      onClick={handleConfirmDiscard}
                      className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-extrabold text-xs cursor-pointer"
                    >
                      Confirm Discard & Move Robber
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Player Resource Hand Bar */}
            <div className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-2xl p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--theme-text-secondary)]">
                  Your Resource Hand ({totalResourceCount(displayState.player.resources)} Cards)
                </span>
                <span className="text-[11px] font-mono text-[var(--theme-text-secondary)] tabular-nums">
                  Supply Left · Roads {MAX_ROADS - displayState.player.roadsBuilt} · Towns{' '}
                  {MAX_SETTLEMENTS - displayState.player.settlementsBuilt} · Cities{' '}
                  {MAX_CITIES - displayState.player.citiesBuilt}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {RESOURCE_TYPES.map((r) => {
                  const meta = RESOURCE_META[r];
                  const count = displayState.player.resources[r];
                  return (
                    <div
                      key={r}
                      className="rounded-xl p-2.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)]/70 flex flex-col items-center gap-0.5 text-center"
                    >
                      <span className="text-xl">{meta.emoji}</span>
                      <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">
                        {meta.short}
                      </span>
                      <span className="text-base font-black font-mono text-[var(--theme-text-primary)] tabular-nums">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Sidebar: Build / Dev Cards / Trade */}
          <div className="bg-[var(--theme-surface-card)] border border-[var(--theme-border-hairline)] rounded-3xl p-4 flex flex-col gap-3.5 shadow-xl">
            {/* Sidebar Navigation Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--theme-bg-canvas)]/80 border border-[var(--theme-border-hairline)]">
              <button
                type="button"
                onClick={() => setSideTab('build')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  sideTab === 'build'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                }`}
              >
                <Hammer className="w-3.5 h-3.5" />
                <span>Build</span>
              </button>
              <button
                type="button"
                onClick={() => setSideTab('dev')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  sideTab === 'dev'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Dev ({displayState.player.devCards.length + displayState.player.newDevCards.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSideTab('trade')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  sideTab === 'trade'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text-primary)]'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Trade</span>
              </button>
            </div>

            {sideTab === 'build' && (
              <div className="flex flex-col gap-2.5">
                {buildMode !== 'none' && (
                  <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-xs text-amber-200 flex items-center justify-between gap-2">
                    <span>
                      Click a glowing target on the map to build your{' '}
                      <strong className="capitalize">{buildMode}</strong>.
                    </span>
                    <button
                      type="button"
                      onClick={() => setBuildMode('none')}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {/* Road */}
                <button
                  type="button"
                  disabled={!canBuildRoad && buildMode !== 'road'}
                  onClick={() => setBuildMode((m) => (m === 'road' ? 'none' : 'road'))}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    buildMode === 'road'
                      ? 'bg-cyan-500/20 border-cyan-400 ring-1 ring-cyan-400'
                      : 'bg-[var(--theme-bg-canvas)]/70 border-[var(--theme-border-hairline)] hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--theme-text-primary)]">
                      🛤️ Build Road
                    </span>
                    <span className="text-[10px] font-mono text-[var(--theme-text-secondary)]">
                      {buildMode === 'road' ? 'Selecting Edge...' : '0 VP (5+ = +2)'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--theme-text-secondary)] mt-1">
                    Cost: 1🌲 Wood + 1🧱 Brick
                  </div>
                </button>

                {/* Settlement */}
                <button
                  type="button"
                  disabled={!canBuildSettlement && buildMode !== 'settlement'}
                  onClick={() => setBuildMode((m) => (m === 'settlement' ? 'none' : 'settlement'))}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    buildMode === 'settlement'
                      ? 'bg-cyan-500/20 border-cyan-400 ring-1 ring-cyan-400'
                      : 'bg-[var(--theme-bg-canvas)]/70 border-[var(--theme-border-hairline)] hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--theme-text-primary)]">
                      🏠 Build Settlement
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-bold">+1 VP</span>
                  </div>
                  <div className="text-[11px] text-[var(--theme-text-secondary)] mt-1">
                    Cost: 1🌲 Wood + 1🧱 Brick + 1🐑 Sheep + 1🌾 Wheat
                  </div>
                </button>

                {/* City */}
                <button
                  type="button"
                  disabled={!canBuildCity && buildMode !== 'city'}
                  onClick={() => setBuildMode((m) => (m === 'city' ? 'none' : 'city'))}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    buildMode === 'city'
                      ? 'bg-cyan-500/20 border-cyan-400 ring-1 ring-cyan-400'
                      : 'bg-[var(--theme-bg-canvas)]/70 border-[var(--theme-border-hairline)] hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--theme-text-primary)]">
                      🏰 Upgrade to City
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-bold">+1 VP (2× Yield)</span>
                  </div>
                  <div className="text-[11px] text-[var(--theme-text-secondary)] mt-1">
                    Cost: 2🌾 Wheat + 3⛰️ Ore
                  </div>
                </button>

                {/* Buy Dev Card */}
                <button
                  type="button"
                  disabled={!canBuyDev}
                  onClick={handleBuyDevCard}
                  className="p-3 rounded-2xl border bg-[var(--theme-bg-canvas)]/70 border-[var(--theme-border-hairline)] hover:border-purple-400/60 text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--theme-text-primary)]">
                      🃏 Buy Development Card
                    </span>
                    <span className="text-[10px] font-mono text-purple-300">
                      Deck: {displayState.devDeck.length}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--theme-text-secondary)] mt-1">
                    Cost: 1🐑 Sheep + 1🌾 Wheat + 1⛰️ Ore
                  </div>
                </button>
              </div>
            )}

            {sideTab === 'dev' && (
              <div className="flex flex-col gap-2.5">
                <div className="p-2.5 rounded-xl bg-[var(--theme-bg-canvas)]/70 border border-[var(--theme-border-hairline)] flex items-center justify-between text-xs">
                  <span className="text-[var(--theme-text-secondary)] flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-400" />
                    Hidden Victory Point Cards
                  </span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    {displayState.player.vpCards} (+{displayState.player.vpCards} VP)
                  </span>
                </div>

                {displayState.devCardPlayedThisTurn && (
                  <p className="text-[11px] text-amber-300 px-1">
                    1 Development Card already played this turn.
                  </p>
                )}

                {activeDevPicker === 'year_of_plenty' && (
                  <div className="p-3 rounded-2xl bg-slate-900 border border-cyan-500/50 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span>Year of Plenty — Pick 2 Resources</span>
                      <button
                        type="button"
                        onClick={() => setActiveDevPicker(null)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {[0, 1].map((slot) => (
                        <select
                          key={slot}
                          value={yopPicks[slot]}
                          onChange={(e) => {
                            const val = e.target.value as ResourceType;
                            setYopPicks((prev) =>
                              slot === 0 ? [val, prev[1]] : [prev[0], val]
                            );
                          }}
                          className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                        >
                          {RESOURCE_TYPES.map((r) => (
                            <option key={r} value={r}>
                              {RESOURCE_META[r].emoji} {RESOURCE_META[r].short}
                            </option>
                          ))}
                        </select>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleConfirmYearOfPlenty}
                      className="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Collect 2 Resources</span>
                    </button>
                  </div>
                )}

                {activeDevPicker === 'monopoly' && (
                  <div className="p-3 rounded-2xl bg-slate-900 border border-amber-500/50 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span>Monopoly — Claim All AI Cards Of:</span>
                      <button
                        type="button"
                        onClick={() => setActiveDevPicker(null)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <select
                      value={monopolyPick}
                      onChange={(e) => setMonopolyPick(e.target.value as ResourceType)}
                      className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    >
                      {RESOURCE_TYPES.map((r) => (
                        <option key={r} value={r}>
                          {RESOURCE_META[r].emoji} {RESOURCE_META[r].short}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleConfirmMonopoly}
                      className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Claim Monopoly</span>
                    </button>
                  </div>
                )}

                {groupedPlayableDevs.map(({ type, readyCount, freshCount }) => {
                  const meta = DEV_CARD_META[type];
                  const canPlay =
                    displayState.phase === 'action' &&
                    !displayState.devCardPlayedThisTurn &&
                    readyCount > 0;
                  return (
                    <div
                      key={type}
                      className="p-3 rounded-2xl border border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)]/70 flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--theme-text-primary)]">
                          {meta.emoji} {meta.name}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-[var(--theme-text-secondary)] tabular-nums">
                            Ready: {readyCount}
                            {freshCount > 0 ? ` (+${freshCount} new)` : ''}
                          </span>
                          <button
                            type="button"
                            disabled={!canPlay}
                            onClick={() => handlePlayDevCard(type)}
                            className="px-2.5 py-1 rounded-lg bg-purple-500 hover:bg-purple-400 disabled:opacity-35 disabled:cursor-not-allowed text-white font-bold text-[11px] cursor-pointer"
                          >
                            Play
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-[var(--theme-text-secondary)] leading-snug">
                        {meta.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {sideTab === 'trade' && (
              <div className="flex flex-col gap-3">
                {/* Maritime / Bank Trade */}
                <div className="p-3 rounded-2xl border border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)]/70 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--theme-text-primary)] flex items-center gap-1.5">
                      <Anchor className="w-3.5 h-3.5 text-cyan-400" />
                      Maritime / Bank Trade
                    </span>
                    <span className="text-[11px] font-mono font-bold text-cyan-300">
                      Ratio {bankRatio}:1
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-[var(--theme-text-secondary)] block mb-1">
                        Give ({bankRatio}x)
                      </span>
                      <select
                        value={bankGive}
                        onChange={(e) => setBankGive(e.target.value as ResourceType)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                      >
                        {RESOURCE_TYPES.map((r) => (
                          <option key={r} value={r}>
                            {RESOURCE_META[r].emoji} {RESOURCE_META[r].short} ({displayState.player.resources[r]})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--theme-text-secondary)] block mb-1">
                        Receive (1x)
                      </span>
                      <select
                        value={bankReceive}
                        onChange={(e) => setBankReceive(e.target.value as ResourceType)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                      >
                        {RESOURCE_TYPES.map((r) => (
                          <option key={r} value={r}>
                            {RESOURCE_META[r].emoji} {RESOURCE_META[r].short}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={
                      displayState.phase !== 'action' ||
                      bankGive === bankReceive ||
                      displayState.player.resources[bankGive] < bankRatio
                    }
                    onClick={handleBankTrade}
                    className="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Trade {bankRatio} {RESOURCE_META[bankGive].short} → 1 {RESOURCE_META[bankReceive].short}
                  </button>
                </div>

                {/* Trade Proposal with AI */}
                <div className="p-3 rounded-2xl border border-[var(--theme-border-hairline)] bg-[var(--theme-bg-canvas)]/70 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--theme-text-primary)] flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-rose-400" />
                      Propose Trade to AI
                    </span>
                    <div className="flex items-center gap-1">
                      {([1, 2] as const).map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => setAiOfferQty(qty)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            aiOfferQty === qty
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {qty}:1
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-[var(--theme-text-secondary)] block mb-1">
                        You Offer ({aiOfferQty}x)
                      </span>
                      <select
                        value={aiOfferRes}
                        onChange={(e) => setAiOfferRes(e.target.value as ResourceType)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                      >
                        {RESOURCE_TYPES.map((r) => (
                          <option key={r} value={r}>
                            {RESOURCE_META[r].emoji} {RESOURCE_META[r].short} ({displayState.player.resources[r]})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--theme-text-secondary)] block mb-1">
                        You Want (1x)
                      </span>
                      <select
                        value={aiRequestRes}
                        onChange={(e) => setAiRequestRes(e.target.value as ResourceType)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                      >
                        {RESOURCE_TYPES.map((r) => (
                          <option key={r} value={r}>
                            {RESOURCE_META[r].emoji} {RESOURCE_META[r].short}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {tradeFeedback && (
                    <p className="text-[11px] text-amber-300 leading-snug">{tradeFeedback}</p>
                  )}

                  <button
                    type="button"
                    disabled={
                      displayState.phase !== 'action' ||
                      aiOfferRes === aiRequestRes ||
                      displayState.player.resources[aiOfferRes] < aiOfferQty
                    }
                    onClick={handleProposeAiTrade}
                    className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Offer {aiOfferQty} {RESOURCE_META[aiOfferRes].short} for 1{' '}
                    {RESOURCE_META[aiRequestRes].short}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </BaseGameContainer>
  );
};

export default CatanGame;
