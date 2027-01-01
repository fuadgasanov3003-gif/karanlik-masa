import { describe, it, expect } from 'vitest';
import {
  addBot,
  auditBanker,
  bankerEmbezzle,
  createRoom,
  endTurn,
  joinRoom,
  proposePartnership,
  respondTradeOffer,
  rollDice,
  runBotStep,
  sellShareToBank,
  skipDisconnectedTurn,
  startGame,
} from './gameEngine.js';

describe('Karanlık Masa — Stability, Chaos & Full 50-Turn Simulation Tests', () => {
  it('completes 5 full 50-turn games end-to-end without any stall, crash, or NaN state', () => {
    for (let run = 0; run < 5; run++) {
      const { room, host } = createRoom(`SIM${run}`, `s_${run}`, 'Patron');
      addBot(room, host.id);
      addBot(room, host.id);
      addBot(room, host.id);
      expect(startGame(room, host.id).ok).toBe(true);

      // Make host also behave like a bot for full automated simulation
      host.isBot = true;

      let safetySteps = 0;
      while (room.status === 'playing' && safetySteps < 2000) {
        // Periodically trigger Banker embezzlement to stress-test audits, salary drops & rescues
        const banker = room.players.find((p) => p.role === 'banker' && !p.bankrupt);
        if (banker && safetySteps % 15 === 0 && !room.bankerEmbezzledThisTurn && !room.rescue) {
          bankerEmbezzle(room, banker.id, safetySteps % 30 === 0 ? 'skim' : 'small');
        }

        const progressed = runBotStep(room);
        expect(progressed).toBe(true);
        safetySteps += 1;

        for (const p of room.players) {
          expect(Number.isFinite(p.cash)).toBe(true);
          expect(p.position).toBeGreaterThanOrEqual(0);
          expect(p.position).toBeLessThan(40);
        }
      }

      expect(room.status).toBe('finished');
      expect(room.endGameAwards.length).toBe(4);
      expect(room.endGameAwards[0].rank).toBe(1);
    }
  });

  it('never infinite-loops when a Bot co-owns a buildable color group with a broke Human', () => {
    const { room, host } = createRoom('BOTLOOP', 'h1', 'Mert');
    addBot(room, host.id);
    startGame(room, host.id, true);
    const bot = room.players[1];

    // Give Mert + Bot completed Group 8 (tiles 36, 38 & 39) as 50/50 co-owners
    room.tiles[36].owners = [
      { playerId: host.id, percentage: 50 },
      { playerId: bot.id, percentage: 50 },
    ];
    room.tiles[38].owners = [
      { playerId: host.id, percentage: 50 },
      { playerId: bot.id, percentage: 50 },
    ];
    room.tiles[39].owners = [
      { playerId: host.id, percentage: 50 },
      { playerId: bot.id, percentage: 50 },
    ];

    // Human has 70M (cannot afford 50% house share >= 95M on G8, yet won't accidentally enter Rescue on a 65M card), Bot has 1000M
    host.cash = 70;
    bot.cash = 1000;

    // Advance to Bot's turn
    expect(rollDice(room, host.id, 1).ok).toBe(true);
    expect(endTurn(room, host.id).ok).toBe(true);

    // Bot rolls (including possible double bonus rolls) and MUST cleanly end its turn within <= 12 steps (never stuck retrying failed buildHouse!)
    let steps = 0;
    while (room.players[room.currentTurnIndex].id === bot.id && steps < 12) {
      expect(runBotStep(room)).toBe(true);
      steps += 1;
    }
    expect(room.players[room.currentTurnIndex].id).toBe(host.id);
  });

  it('handles simultaneous double-rescue when two players drop below 0M at once', () => {
    const { room, host } = createRoom('RESCUE2', 'h1', 'Ali');
    const j2 = joinRoom(room, 'h2', 'Ece');
    const j3 = joinRoom(room, 'h3', 'Can');
    expect(j2.ok && j3.ok).toBe(true);
    startGame(room, host.id, true);

    const [p0, p1, p2] = room.players; // p0 is Banker
    p1.cash = 5;
    p2.cash = 5;
    room.tiles[1].owners = [{ playerId: p1.id, percentage: 100 }];
    room.tiles[3].owners = [{ playerId: p2.id, percentage: 100 }];

    // Banker skims 15M (settled silently at round wrap) -> advance round on unowned tile 4 so BOTH p1 & p2 stay at 5M until wrap!
    expect(bankerEmbezzle(room, p0.id, 'skim').ok).toBe(true);
    expect(rollDice(room, p0.id, [1, 3]).ok).toBe(true);
    expect(endTurn(room, p0.id).ok).toBe(true);
    expect(rollDice(room, p1.id, [1, 3]).ok).toBe(true);
    expect(endTurn(room, p1.id).ok).toBe(true);
    expect(rollDice(room, p2.id, [1, 3]).ok).toBe(true);
    expect(endTurn(room, p2.id).ok).toBe(true); // Round wraps -> skim settles (-15M) on p1 & p2!

    expect(room.rescue?.playerId).toBe(p1.id);

    // p1 sells tile 1 to recover -> rescue immediately transfers to p2 (still -10M)!
    expect(sellShareToBank(room, p1.id, 1).ok).toBe(true);
    expect(p1.cash).toBeGreaterThanOrEqual(0);
    expect(room.rescue?.playerId).toBe(p2.id);

    // p2 sells tile 3 to recover -> rescue clears completely!
    expect(sellShareToBank(room, p2.id, 3).ok).toBe(true);
    expect(p2.cash).toBeGreaterThanOrEqual(0);
    expect(room.rescue).toBeNull();
    expect(room.turnPhase).toBe('waiting_roll');
  });

  it('keeps jailed false-auditor in post_roll after recovering from rescue so they cannot double-roll', () => {
    const { room, host } = createRoom('AUDRESC', 'h1', 'Ali');
    joinRoom(room, 'h2', 'Ece');
    startGame(room, host.id, true);
    const [p0, p1] = room.players; // p0 = clean banker, p1 = contractor

    expect(rollDice(room, p0.id, 1).ok).toBe(true);
    expect(endTurn(room, p0.id).ok).toBe(true);

    // p1 has 250M + Kadıköy, audits clean banker BEFORE rolling -> -300M fine => -50M + 3-turn Jail
    p1.cash = 250;
    room.tiles[1].owners = [{ playerId: p1.id, percentage: 100 }];
    expect(auditBanker(room, p1.id).ok).toBe(true);
    expect(room.rescue?.playerId).toBe(p1.id);

    // p1 sells Kadıköy (+60M -> cash = +10M) to rescue
    expect(sellShareToBank(room, p1.id, 1).ok).toBe(true);
    expect(room.rescue).toBeNull();
    // Phase MUST be post_roll (cannot roll dice again while just jailed!)
    expect(room.turnPhase).toBe('post_roll');
    expect(rollDice(room, p1.id, 2).ok).toBe(false);
    expect(endTurn(room, p1.id).ok).toBe(true);
  });

  it('allows Host to skip a disconnected human turn cleanly while preserving their seat & properties', () => {
    const { room, host } = createRoom('SKIPTEST', 'h1', 'Mert');
    joinRoom(room, 'h2', 'Selin');
    startGame(room, host.id, true);
    const selin = room.players[1];

    expect(rollDice(room, host.id, 1).ok).toBe(true);
    expect(endTurn(room, host.id).ok).toBe(true);

    // Now it's Selin's turn, but her phone lost signal
    selin.connected = false;
    room.tiles[3].owners = [{ playerId: selin.id, percentage: 100 }];

    // Host skips disconnected Selin's turn
    expect(skipDisconnectedTurn(room, host.id).ok).toBe(true);
    expect(room.players[room.currentTurnIndex].id).toBe(host.id);
    // Selin is NOT bankrupt and still keeps her property & cash!
    expect(selin.bankrupt).toBe(false);
    expect(room.tiles[3].owners[0].playerId).toBe(selin.id);
  });

  it('validates partnership offers cannot hang or corrupt ownership when cancelled/accepted', () => {
    const { room, host } = createRoom('PARTEDGE', 'h1', 'Mert');
    joinRoom(room, 'h2', 'Selin');
    startGame(room, host.id, true);
    const selin = room.players[1];

    expect(rollDice(room, host.id, 1).ok).toBe(true);
    expect(proposePartnership(room, host.id, selin.id, 1, 50).ok).toBe(true);
    const offerId = room.tradeOffers[0].id;
    // Host ends turn without waiting -> partnership_buy offer auto-expires!
    expect(endTurn(room, host.id).ok).toBe(true);
    expect(respondTradeOffer(room, selin.id, offerId, true).ok).toBe(false);
  });
});
