import { describe, it, expect } from 'vitest';
import {
  addBot,
  auditBanker,
  bankerCookBooks,
  bankerEmbezzle,
  bankerLaunderStash,
  bankerRefundVault,
  buildHouse,
  buyTile,
  changeAvatar,
  checkRescueTimeout,
  createRoom,
  endTurn,
  getPublicStateForPlayer,
  joinRoom,
  payBail,
  proposeBuyRequest,
  proposeFullSale,
  proposePartnership,
  proposeSecretSale,
  requestLoan,
  respondLoan,
  respondPact,
  respondTradeOffer,
  rollDice,
  runBotStep,
  sellShareToBank,
  sendWhisper,
  startGame,
  updateDistrictNames,
  updateGameSettings,
} from './gameEngine.js';
import { CRISIS_CARDS, OPPORTUNITY_CARDS } from '../../shared/cards.js';
import {
  BOARD_SIZE,
  calculateTileRent,
  canBuildHouseOnTile,
  DEFAULT_BOARD_TEMPLATES,
  getSalaryForDeficit,
  getTileGridPosition,
  JAIL_TILE_ID,
} from '../../shared/board.js';

function setupFourPlayerGame() {
  const { room, host } = createRoom('KAVACIK', 'sess_1', 'Ali');
  const j2 = joinRoom(room, 'sess_2', 'Ayşe');
  const j3 = joinRoom(room, 'sess_3', 'Mehmet');
  const j4 = joinRoom(room, 'sess_4', 'Zeynep');
  expect(j2.ok && j3.ok && j4.ok).toBe(true);

  const startRes = startGame(room, host.id, true);
  expect(startRes.ok).toBe(true);

  // p0 (Ali) = banker, p1 (Ayşe) = contractor, p2 (Mehmet) = realtor, p3 (Zeynep) = inspector
  const [p0, p1, p2, p3] = room.players;
  return { room, p0, p1, p2, p3 };
}

describe('Karanlık Masa — Symmetrical 11x11 (40-Tile) Game Engine', () => {
  it('has exact 11x11 symmetry: 9 middle tiles on every side + 4 corners = 40 unique perimeter cells and zero cross-edge color groups', () => {
    expect(BOARD_SIZE).toBe(40);
    expect(JAIL_TILE_ID).toBe(10);
    expect(DEFAULT_BOARD_TEMPLATES.length).toBe(40);
    expect(DEFAULT_BOARD_TEMPLATES.filter((t) => t.type === 'district').length).toBe(24);
    expect(DEFAULT_BOARD_TEMPLATES.filter((t) => t.type === 'transit').length).toBe(4);
    expect(DEFAULT_BOARD_TEMPLATES.filter((t) => t.type === 'opportunity').length).toBe(4);
    expect(DEFAULT_BOARD_TEMPLATES.filter((t) => t.type === 'crisis').length).toBe(4);
    expect(OPPORTUNITY_CARDS.length).toBeGreaterThanOrEqual(12);
    expect(CRISIS_CARDS.length).toBeGreaterThanOrEqual(12);

    const coords = new Set<string>();
    let top = 0, right = 0, bottom = 0, left = 0;
    for (let id = 0; id < 40; id++) {
      const { row, col } = getTileGridPosition(id);
      coords.add(`${row},${col}`);
      if (row === 1 && col > 1 && col < 11) top++;
      if (col === 11 && row > 1 && row < 11) right++;
      if (row === 11 && col > 1 && col < 11) bottom++;
      if (col === 1 && row > 1 && row < 11) left++;
    }
    expect(coords.size).toBe(40);
    expect(top).toBe(9);
    expect(right).toBe(9);
    expect(bottom).toBe(9);
    expect(left).toBe(9);

    // Every single color group (G1..G8) MUST lie strictly on ONE straight edge (same row OR same col)
    const groups = new Map<number, { row: number; col: number }[]>();
    for (const t of DEFAULT_BOARD_TEMPLATES) {
      if (t.type === 'district' && t.colorGroup) {
        const list = groups.get(t.colorGroup) || [];
        list.push(getTileGridPosition(t.id));
        groups.set(t.colorGroup, list);
      }
    }
    expect(groups.size).toBe(8);
    for (const [, positions] of groups) {
      expect(positions.length).toBe(3);
      const sameRow = positions.every((p) => p.row === positions[0].row);
      const sameCol = positions.every((p) => p.col === positions[0].col);
      expect(sameRow || sameCol).toBe(true);
    }
  });

  it('rolls 2 fair 1-6 dice by default, grants bonus roll on doubles, and sends player to Jail on 3rd consecutive double', () => {
    const { room, p0 } = setupFourPlayerGame();
    expect(room.maxTurns).toBe(50);

    // Default random roll produces 2 independent dice (1..6 each, sum 2..12)
    expect(rollDice(room, p0.id).ok).toBe(true);
    expect(room.lastDice?.length).toBe(2);
    expect(room.lastDice![0]).toBeGreaterThanOrEqual(1);
    expect(room.lastDice![0]).toBeLessThanOrEqual(6);
    expect(room.lastDice![1]).toBeGreaterThanOrEqual(1);
    expect(room.lastDice![1]).toBeLessThanOrEqual(6);

    // Reset p0 and test 3 consecutive doubles -> automatic Jail!
    p0.position = 0;
    p0.consecutiveDoubles = 0;
    p0.jailTurns = 0;
    room.turnPhase = 'waiting_roll';
    room.doubleBonusRoll = false;

    // 1st double: [2, 2] -> moves to tile 4 (Kalamış), grants bonus roll!
    expect(rollDice(room, p0.id, [2, 2]).ok).toBe(true);
    expect(p0.position).toBe(4);
    expect(p0.consecutiveDoubles).toBe(1);
    expect(room.doubleBonusRoll).toBe(true);
    expect(endTurn(room, p0.id).ok).toBe(false); // must take bonus roll!

    // 2nd double: [1, 1] -> moves to tile 6 (Üsküdar), grants 2nd bonus roll!
    expect(rollDice(room, p0.id, [1, 1]).ok).toBe(true);
    expect(p0.position).toBe(6);
    expect(p0.consecutiveDoubles).toBe(2);
    expect(room.doubleBonusRoll).toBe(true);

    // 3rd consecutive double: [3, 3] -> STRAIGHT TO JAIL (tile 10) for 3 turns!
    const jailRoll = rollDice(room, p0.id, [3, 3]);
    expect(jailRoll.ok).toBe(true);
    expect(jailRoll.sound).toBe('alarm');
    expect(p0.position).toBe(JAIL_TILE_ID);
    expect(p0.jailTurns).toBe(3);
    expect(p0.consecutiveDoubles).toBe(0);
    expect(room.doubleBonusRoll).toBe(false);
    expect(endTurn(room, p0.id).ok).toBe(true);

    // Verify 3-turn Jail + classic doubles free escape!
    const { room: jailRoom, p0: jp0, p1: jp1, p2: jp2, p3: jp3 } = setupFourPlayerGame();
    jp0.position = JAIL_TILE_ID;
    jp0.jailTurns = 3;
    // Turn 1 in Jail: non-double [2, 5] -> stays in Jail, 2 turns left
    expect(rollDice(jailRoom, jp0.id, [2, 5]).ok).toBe(true);
    expect(jp0.position).toBe(JAIL_TILE_ID);
    expect(jp0.jailTurns).toBe(2);
    expect(endTurn(jailRoom, jp0.id).ok).toBe(true);
    // Advance back to jp0
    expect(rollDice(jailRoom, jp1.id, [1, 2]).ok && endTurn(jailRoom, jp1.id).ok).toBe(true);
    expect(rollDice(jailRoom, jp2.id, [1, 2]).ok && endTurn(jailRoom, jp2.id).ok).toBe(true);
    expect(rollDice(jailRoom, jp3.id, [1, 2]).ok && endTurn(jailRoom, jp3.id).ok).toBe(true);
    // Turn 2 in Jail: rolls DOUBLES [3, 3] -> escapes FREE & moves 6 tiles (10 -> 16 Galata), no bonus roll!
    expect(rollDice(jailRoom, jp0.id, [3, 3]).ok).toBe(true);
    expect(jp0.jailTurns).toBe(0);
    expect(jp0.position).toBe(16);
    expect(jailRoom.doubleBonusRoll).toBe(false);
    expect(endTurn(jailRoom, jp0.id).ok).toBe(true);

    // Wrap around tile 38 -> 1 collects 200M salary
    const { room: wrapRoom, p0: wp0 } = setupFourPlayerGame();
    expect(wp0.cash).toBe(2000);
    wp0.position = 38;
    const cashBeforeWrap = wp0.cash;
    expect(rollDice(wrapRoom, wp0.id, [1, 2]).ok).toBe(true); // (38 + 3) % 40 = 1 (Kadıköy)
    expect(wp0.position).toBe(1);
    expect(wp0.cash).toBe(cashBeforeWrap + 200);
  });

  it('supports host custom district names, configurable turns (0/30/50/70), unique avatars, bots, and human Banker priority', () => {
    const { room, host } = createRoom('MODA', 's_host', 'Can', '🦊');
    // Second player tries to pick the exact same avatar '🦊' -> auto-assigned a distinct free avatar!
    const j2 = joinRoom(room, 's_guest', 'Ece', '🦊');
    expect(j2.ok).toBe(true);
    expect(j2.player!.avatar).not.toBe('🦊');

    // Guest cannot switch to host's taken avatar '🦊', but CAN switch to an unused avatar '🐸'
    expect(changeAvatar(room, j2.player!.id, '🦊').ok).toBe(false);
    expect(changeAvatar(room, j2.player!.id, '🐸').ok).toBe(true);
    expect(j2.player!.avatar).toBe('🐸');

    expect(addBot(room, host.id).ok).toBe(true);
    // Test unlimited mode (maxTurns = 0)
    expect(updateGameSettings(room, host.id, { maxTurns: 0 }).ok).toBe(true);
    expect(room.maxTurns).toBe(0);

    expect(updateDistrictNames(room, host.id, { 1: 'Bizim Kahve' }).ok).toBe(true);
    expect(room.tiles[1].name).toBe('Bizim Kahve');

    const recon = joinRoom(room, 's_host', 'Can');
    expect(recon.ok && recon.reconnected && recon.player?.id === host.id).toBe(true);

    expect(startGame(room, host.id).ok).toBe(true);
    const banker = room.players.find((p) => p.role === 'banker');
    expect(banker && !banker.isBot).toBe(true);
    expect(room.tiles[1].name).toBe('Bizim Kahve');
  });

  it('blocks house building until full color group is owned solo OR united via partnership coalition', () => {
    const { room, p0, p1 } = setupFourPlayerGame();

    // Group 1 consists of tiles 1 (Kadıköy), 3 (Moda), 4 (Kalamış)
    room.tiles[1].owners = [{ playerId: p0.id, percentage: 100 }];
    room.tiles[3].owners = [{ playerId: p0.id, percentage: 100 }];

    // 1. Tile 4 (Kalamış) is still unowned -> CANNOT build!
    expect(buildHouse(room, p0.id, 1).ok).toBe(false);
    expect(canBuildHouseOnTile(room.tiles[1], room.tiles, p0.id).unownedTiles.length).toBe(1);

    // 2. Rival p1 buys tile 4 (Kalamış) -> STILL CANNOT build because no partnership!
    room.tiles[4].owners = [{ playerId: p1.id, percentage: 100 }];
    const blockedCheck = canBuildHouseOnTile(room.tiles[1], room.tiles, p0.id);
    expect(blockedCheck.allowed).toBe(false);
    expect(blockedCheck.rivalOwnerIds).toContain(p1.id);
    expect(buildHouse(room, p0.id, 1).ok).toBe(false);
    expect(buildHouse(room, p1.id, 4).ok).toBe(false);

    // 3. p0 and p1 form a 60/40 partnership on Kadıköy (tile 1)!
    expect(proposePartnership(room, p0.id, p1.id, 1, 40, 40).ok).toBe(true);
    expect(respondTradeOffer(room, p1.id, room.tradeOffers[0].id, true).ok).toBe(true);

    // 4. NOW coalition {p0, p1} covers ALL 3 tiles of Group 1!
    // BOTH p0 (on Kadıköy & Moda) and p1 (on Kadıköy & Kalamış) can build houses!
    expect(canBuildHouseOnTile(room.tiles[1], room.tiles, p0.id).allowed).toBe(true);
    expect(canBuildHouseOnTile(room.tiles[3], room.tiles, p0.id).allowed).toBe(true);
    expect(canBuildHouseOnTile(room.tiles[4], room.tiles, p1.id).allowed).toBe(true);
    expect(buildHouse(room, p0.id, 3).ok).toBe(true); // Moda built!
    expect(buildHouse(room, p1.id, 4).ok).toBe(true); // Kalamış built!
    expect(room.tiles[3].houses).toBe(1);
    expect(room.tiles[4].houses).toBe(1);

    // 5. Solo monopoly + 4 houses + Hotel (level 5) test on Group 8 (tiles 36 Karaköy, 38 Bağdat Cad. & 39 Sarıyer Yalı)
    room.tiles[36].owners = [{ playerId: p0.id, percentage: 100 }];
    room.tiles[38].owners = [{ playerId: p0.id, percentage: 100 }];
    expect(buildHouse(room, p0.id, 38).ok).toBe(false); // missing tile 39
    room.tiles[39].owners = [{ playerId: p0.id, percentage: 100 }];
    // Build 4 houses + 1 Hotel on Bağdat Cad. (baseRent 98, houseCost 210, hotelCost 315)
    expect(buildHouse(room, p0.id, 38).ok).toBe(true); // 1 ev
    expect(buildHouse(room, p0.id, 38).ok).toBe(true); // 2 ev
    expect(buildHouse(room, p0.id, 38).ok).toBe(true); // 3 ev
    expect(buildHouse(room, p0.id, 38).ok).toBe(true); // 4 ev
    expect(buildHouse(room, p0.id, 38).ok).toBe(true); // 🏨 1 Otel!
    expect(room.tiles[38].houses).toBe(5);
    expect(calculateTileRent(room.tiles[38], room.tiles)).toBe(Math.round(98 * 9.5)); // 931M!
    expect(buildHouse(room, p0.id, 38).ok).toBe(false); // max level reached!
  });

  it('scales transit rent across 1..4 owned transit hubs', () => {
    const { room, p0 } = setupFourPlayerGame();
    const transits = room.tiles.filter((t) => t.type === 'transit');
    transits[0].owners = [{ playerId: p0.id, percentage: 100 }];
    expect(calculateTileRent(transits[0], room.tiles)).toBe(35);
    transits[1].owners = [{ playerId: p0.id, percentage: 100 }];
    expect(calculateTileRent(transits[0], room.tiles)).toBe(70);
    transits[2].owners = [{ playerId: p0.id, percentage: 100 }];
    expect(calculateTileRent(transits[0], room.tiles)).toBe(110);
    transits[3].owners = [{ playerId: p0.id, percentage: 100 }];
    expect(calculateTileRent(transits[0], room.tiles)).toBe(160);
  });

  it('splits rent & house costs proportionally across partners, applies contractor discount & realtor 5% commission', () => {
    const { room, p0, p1, p2, p3 } = setupFourPlayerGame();

    // Give p0 tiles 1 & 4 so partnering with p1 on tile 3 (Moda, price 115, rent 20, houseCost 60) completes Group 1!
    room.tiles[1].owners = [{ playerId: p0.id, percentage: 100 }];
    room.tiles[4].owners = [{ playerId: p0.id, percentage: 100 }];

    expect(rollDice(room, p0.id, 3).ok).toBe(true); // tile 3 Moda
    const propRes = proposePartnership(room, p0.id, p1.id, 3, 40);
    expect(propRes.ok).toBe(true);
    const offer = room.tradeOffers[0]; // 40% of 115 = 46M

    const p0CashBefore = p0.cash;
    const p1CashBefore = p1.cash;
    const p2CashBefore = p2.cash; // realtor!

    expect(respondTradeOffer(room, p1.id, offer.id, true).ok).toBe(true);
    expect(p0.cash).toBe(p0CashBefore - 69);
    expect(p1.cash).toBe(p1CashBefore - 46);
    expect(p2.cash).toBe(p2CashBefore + 6); // round(5% of 115) = 6

    // Build house on Moda (houseCost 60): p0 (60%) pays 36M, p1 (40%, contractor -15%) pays round(24*0.85)=20M
    const p0BeforeHouse = p0.cash;
    const p1BeforeHouse = p1.cash;
    expect(buildHouse(room, p0.id, 3).ok).toBe(true);
    expect(p0.cash).toBe(p0BeforeHouse - 36);
    expect(p1.cash).toBe(p1BeforeHouse - 20);

    expect(endTurn(room, p0.id).ok).toBe(true);
    expect(rollDice(room, p1.id, 5).ok).toBe(true);
    expect(endTurn(room, p1.id).ok).toBe(true);

    // p2 lands on Moda (1 house -> rent = 20 * 2 = 40M -> p0 +24, p1 +16)
    const p0BeforeRent = p0.cash;
    const p1BeforeRent = p1.cash;
    const p2BeforeRent = p2.cash;
    expect(rollDice(room, p2.id, 3).ok).toBe(true);
    expect(p2.cash).toBe(p2BeforeRent - 40);
    expect(p0.cash).toBe(p0BeforeRent + 24);
    expect(p1.cash).toBe(p1BeforeRent + 16);
    expect(p3.cash).toBe(2000);
  });

  it('handles secret share sale (betrayal) anonymously and hides pending offer from co-owner', () => {
    const { room, p0, p1, p3 } = setupFourPlayerGame();

    expect(rollDice(room, p0.id, 1).ok).toBe(true);
    expect(buyTile(room, p0.id, 1).ok).toBe(true);
    expect(proposePartnership(room, p0.id, p1.id, 1, 50, 50).ok).toBe(true);
    expect(respondTradeOffer(room, p1.id, room.tradeOffers[0].id, true).ok).toBe(true);

    const secRes = proposeSecretSale(room, p1.id, p3.id, 1, 90);
    expect(secRes.ok).toBe(true);
    const secOffer = room.tradeOffers.find((o) => o.type === 'secret_sale')!;

    expect(getPublicStateForPlayer(room, p0.id).tradeOffers.some((o) => o.id === secOffer.id)).toBe(false);
    expect(getPublicStateForPlayer(room, p3.id).tradeOffers.some((o) => o.id === secOffer.id)).toBe(true);

    expect(respondTradeOffer(room, p3.id, secOffer.id, true).ok).toBe(true);
    expect(room.tiles[1].owners.some((o) => o.playerId === p3.id && o.percentage === 50)).toBe(true);
    expect(p1.stats.secretSalesCount).toBe(1);

    const anonymousNews = room.news.find((n) => n.category === 'secret');
    expect(anonymousNews?.text).toContain('Bir hissede gizli el değişimi oldu!');
    expect(anonymousNews?.text).not.toContain(p1.name);
  });

  it('hides Banker steals in secret offshore stash, delays salary drop until round wrap, and seizes stash on audit', () => {
    const { room, p0, p1, p2, p3 } = setupFourPlayerGame();
    expect(p0.role).toBe('banker');

    // Large heist (+200M) goes to SECRET STASH (public cash stays 2000M — zero instant giveaway!)
    expect(bankerEmbezzle(room, p0.id, 'large').ok).toBe(true);
    expect(p0.cash).toBe(2000);
    expect(room.bankerStash).toBe(200);
    expect(room.vaultDeficit).toBe(200);
    // Salary does NOT drop immediately on the exact millisecond of click
    expect(room.currentSalary).toBe(200);
    expect(getSalaryForDeficit(80)).toBe(200); // 1 small steal (+80M) stays completely invisible!
    expect(getSalaryForDeficit(400)).toBe(140);

    // Banker launders 100M to visible cash
    expect(bankerLaunderStash(room, p0.id, 100).ok).toBe(true);
    expect(p0.cash).toBe(2100);
    expect(room.bankerStash).toBe(100);

    // Cook books (-60M, ages trace) & Refund vault (-100M)
    const traceTurnBefore = room.embezzleLogs[0].turn;
    expect(bankerCookBooks(room, p0.id).ok).toBe(true);
    expect(room.embezzleLogs[0].turn).toBe(traceTurnBefore - 1);

    expect(bankerRefundVault(room, p0.id).ok).toBe(true);
    expect(room.vaultDeficit).toBe(100);

    expect(rollDice(room, p0.id, [1, 3]).ok).toBe(true);
    expect(endTurn(room, p0.id).ok).toBe(true);

    // p1 audits corrupt Banker p0 -> 400M penalty seized from stash first, then visible cash!
    const p1Before = p1.cash;
    const p2Before = p2.cash;
    const p3Before = p3.cash;
    const p0TotalBeforeAudit = p0.cash + room.bankerStash;
    expect(auditBanker(room, p1.id).ok).toBe(true);
    expect(room.lastAuditResult?.caught).toBe(true);
    expect(room.lastAuditResult?.penaltyPaid).toBe(400);
    expect(room.bankerStash).toBe(0);
    expect(p0.cash).toBe(p0TotalBeforeAudit - 400);
    expect(p1.cash).toBe(p1Before + 134); // floor(400/3)=133 + remainder 1
    expect(p2.cash).toBe(p2Before + 133);
    expect(p3.cash).toBe(p3Before + 133);
    expect(p1.role).toBe('banker');

    // New Banker p1 queues 'skim' (+90M into p1's secret stash, 30M/player applied silently on round wrap!)
    expect(bankerEmbezzle(room, p1.id, 'skim').ok).toBe(true);
    expect(room.bankerStash).toBe(90);
    expect(room.pendingSkimCount).toBe(1);
  });

  it('enforces Whisper Secret Pacts: Audit Truce blocks auditing, Rent Waiver waives rent once, and Bots reply', () => {
    const { room, p0, p1 } = setupFourPlayerGame();

    expect(sendWhisper(room, p0.id, p1.id, 'Beni denetleme!', 40, 'audit_truce').ok).toBe(true);
    const trucePact = room.secretPacts[0];
    expect(respondPact(room, p1.id, trucePact.id, true).ok).toBe(true);
    expect(p0.cash).toBe(1960);
    expect(p1.cash).toBe(2040);

    expect(rollDice(room, p0.id, 1).ok).toBe(true);
    expect(buyTile(room, p0.id, 1).ok).toBe(true);
    expect(endTurn(room, p0.id).ok).toBe(true);

    const blockedAudit = auditBanker(room, p1.id);
    expect(blockedAudit.ok).toBe(false);
    expect(blockedAudit.error).toContain('ateşkes');

    expect(sendWhisper(room, p1.id, p0.id, 'Kira alma anlaşalım', 30, 'rent_waiver').ok).toBe(true);
    const waiverPact = room.secretPacts.find((p) => p.type === 'rent_waiver')!;
    expect(respondPact(room, p0.id, waiverPact.id, true).ok).toBe(true);

    const p1BeforeLanding = p1.cash;
    const p0BeforeLanding = p0.cash;
    expect(rollDice(room, p1.id, 1).ok).toBe(true);
    expect(p1.cash).toBe(p1BeforeLanding);
    expect(p0.cash).toBe(p0BeforeLanding);
    expect(waiverPact.status).toBe('used');
  });

  it('penalizes false audit on clean Banker with 300M fine + 3-turn jail (tile 10), while Inspector gets 1 free audit', () => {
    const { room, p0, p1, p2, p3 } = setupFourPlayerGame();

    expect(rollDice(room, p0.id, 4).ok).toBe(true);
    expect(endTurn(room, p0.id).ok).toBe(true);

    const p0CashBefore = p0.cash;
    const p1CashBefore = p1.cash;
    expect(auditBanker(room, p1.id).ok).toBe(true);
    expect(p1.cash).toBe(p1CashBefore - 300);
    expect(p0.cash).toBe(p0CashBefore + 300);
    expect(p1.position).toBe(JAIL_TILE_ID);
    expect(p1.jailTurns).toBe(3);

    expect(endTurn(room, p1.id).ok).toBe(true);
    expect(rollDice(room, p2.id, 4).ok).toBe(true);
    expect(endTurn(room, p2.id).ok).toBe(true);

    const p3CashBefore = p3.cash;
    expect(auditBanker(room, p3.id).ok).toBe(true);
    expect(room.lastAuditResult?.usedFreeAudit).toBe(true);
    expect(p3.cash).toBe(p3CashBefore);

    expect(rollDice(room, p3.id, 4).ok).toBe(true);
    expect(endTurn(room, p3.id).ok).toBe(true);
    expect(rollDice(room, p0.id, 3).ok).toBe(true);
    expect(endTurn(room, p0.id).ok).toBe(true);

    const p1BeforeBail = p1.cash;
    expect(payBail(room, p1.id).ok).toBe(true);
    expect(p1.jailTurns).toBe(0);
    expect(p1.cash).toBe(p1BeforeBail - 250);
  });

  it('resolves Opportunity & Crisis cards, loans, 30s Emergency Rescue, and smooth Bot turns', () => {
    const { room, p0, p1, p2, p3 } = setupFourPlayerGame();

    // Tile 2 Opportunity ('Vergi İadesi', +220M)
    expect(rollDice(room, p0.id, 2, 1).ok).toBe(true);
    expect(p0.cash).toBe(2220);
    expect(endTurn(room, p0.id).ok).toBe(true);

    // Tile 7 Crisis ('Şantiye Grevi', -260M)
    p1.position = 5;
    expect(rollDice(room, p1.id, 2, 2).ok).toBe(true);
    expect(p1.cash).toBe(1740);
    expect(endTurn(room, p1.id).ok).toBe(true);

    // Loan test
    expect(requestLoan(room, p0.id, p1.id, 100).ok).toBe(true);
    const loan = room.loans[0];
    expect(respondLoan(room, p1.id, loan.id, true).ok).toBe(true);
    expect(loan.repayAmount).toBe(120);

    // Emergency rescue on Tax tile (tile 30, -200M)
    room.tiles[1].owners = [{ playerId: p2.id, percentage: 100 }];
    p2.cash = 140;
    p2.position = 28;
    expect(rollDice(room, p2.id, 2).ok).toBe(true); // tile 30 Vergi (-200M) -> -60M
    expect(room.turnPhase).toBe('rescue');
    expect(sellShareToBank(room, p2.id, 1).ok).toBe(true); // +60M -> 0M
    expect(p2.cash).toBe(0);
    expect(room.rescue).toBeNull();
    expect(endTurn(room, p2.id).ok).toBe(true);
    expect(rollDice(room, p3.id, 1).ok).toBe(true);
    expect(endTurn(room, p3.id).ok).toBe(true);

    // Timeout bankruptcy check
    p0.cash = 10;
    p0.position = 28;
    expect(rollDice(room, p0.id, 2).ok).toBe(true);
    expect(checkRescueTimeout(room, room.rescue!.deadline + 1000)).toBe(true);
    expect(p0.bankrupt).toBe(true);

    // Bot loop test
    const { room: botRoom, host } = createRoom('BOTTEST', 's1', 'Patron');
    addBot(botRoom, host.id);
    addBot(botRoom, host.id);
    startGame(botRoom, host.id);
    expect(rollDice(botRoom, host.id, 4).ok).toBe(true);
    expect(endTurn(botRoom, host.id).ok).toBe(true);
    let steps = 0;
    while (botRoom.players[botRoom.currentTurnIndex].isBot && steps < 40) {
      expect(runBotStep(botRoom)).toBe(true);
      steps += 1;
    }
    expect(botRoom.turnNumber).toBe(2);
  });

  it('supports full-share sales (proposeFullSale) and rival buy requests (proposeBuyRequest) in normal play and during 45s Emergency Rescue', () => {
    const { room, p0, p1, p2, p3 } = setupFourPlayerGame();
    // p2 is Realtor!

    // 1. Normal direct buy request: p1 owns Kadıköy (100M); p0 bids 180M to buy it outright!
    room.tiles[1].owners = [{ playerId: p1.id, percentage: 100 }];
    const p0Before = p0.cash;
    const p1Before = p1.cash;
    const p2Before = p2.cash;
    expect(proposeBuyRequest(room, p0.id, p1.id, 1, 180).ok).toBe(true);
    const buyOffer = room.tradeOffers.find((o) => o.type === 'buy_request')!;
    expect(respondTradeOffer(room, p1.id, buyOffer.id, true).ok).toBe(true);
    expect(p0.cash).toBe(p0Before - 180);
    expect(p1.cash).toBe(p1Before + 180);
    expect(p2.cash).toBe(p2Before + 9); // 5% Realtor commission on 180M!
    expect(room.tiles[1].owners).toEqual([{ playerId: p0.id, percentage: 100 }]);

    // 2. Emergency Rescue full-share sale at ABOVE face value (saves player where 60% bank refund would fail!)
    // p3 owns Nişantaşı (tile 24, price 250M; bank 60% would only give 150M). p3 drops to -180M!
    room.tiles[24].owners = [{ playerId: p3.id, percentage: 100 }];
    p3.cash = 20;
    p3.position = 28;
    // Roll to tile 30 Vergi (-200M) -> cash = -180M -> triggers 45s Emergency Rescue!
    room.currentTurnIndex = 3;
    room.turnPhase = 'waiting_roll';
    expect(rollDice(room, p3.id, 2).ok).toBe(true);
    expect(room.turnPhase).toBe('rescue');
    expect(room.rescue?.playerId).toBe(p3.id);

    // p3 offers Nişantaşı (100%) to p1 for 320M (higher than 250M face value!) right during Rescue
    expect(proposeFullSale(room, p3.id, p1.id, 24, 320).ok).toBe(true);
    const rescueOffer = room.tradeOffers.find((o) => o.type === 'full_sale')!;
    const p1BeforeBuy = p1.cash;
    expect(respondTradeOffer(room, p1.id, rescueOffer.id, true).ok).toBe(true);
    expect(p1.cash).toBe(p1BeforeBuy - 320);
    expect(p3.cash).toBe(140); // -180 + 320 = +140M -> SAVED from bankruptcy!
    expect(room.rescue).toBeNull();
    expect(room.tiles[24].owners).toEqual([{ playerId: p1.id, percentage: 100 }]);

    // 3. Bot responds immediately to Human's emergency full_sale offer during Human Rescue!
    const { room: botRoom, host } = createRoom('BOTRESC', 'h1', 'Mert');
    addBot(botRoom, host.id);
    startGame(botRoom, host.id, true);
    const bot = botRoom.players[1];
    // Bot already owns Moda (3) so it wants Kadıköy (1, 100M) even at 130M!
    botRoom.tiles[3].owners = [{ playerId: bot.id, percentage: 100 }];
    botRoom.tiles[1].owners = [{ playerId: host.id, percentage: 100 }];
    host.cash = 100;
    host.position = 28;
    expect(rollDice(botRoom, host.id, 2).ok).toBe(true); // tile 30 Vergi (-200M) -> -100M Rescue!
    expect(botRoom.rescue?.playerId).toBe(host.id);
    expect(proposeFullSale(botRoom, host.id, bot.id, 1, 130).ok).toBe(true);
    expect(runBotStep(botRoom)).toBe(true);
    expect(host.cash).toBe(30); // -100 + 130 = +30M -> Bot accepted and rescued Human!
    expect(botRoom.rescue).toBeNull();
  });
});
