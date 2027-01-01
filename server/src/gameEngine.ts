import { randomInt } from 'crypto';
import {
  ActiveCardModal,
  AuditResult,
  AVATARS,
  CardDefinition,
  ChatMessage,
  EmbezzleRecord,
  EndGameAward,
  LoanRecord,
  NewsItem,
  PactType,
  PLAYER_COLORS,
  PlayerState,
  PlayerStats,
  RescueState,
  RoleType,
  RoomPublicState,
  SecretPact,
  ShareHolding,
  TileState,
  TradeOffer,
  TurnPhase,
} from '../../shared/types.js';
import {
  BOARD_SIZE,
  calculateTileRent,
  canBuildHouseOnTile,
  createInitialBoard,
  getHotelCost,
  getNextBuildCost,
  getSalaryForDeficit,
  JAIL_TILE_ID,
  MAX_BUILDING_LEVEL,
} from '../../shared/board.js';
import { CRISIS_CARDS, OPPORTUNITY_CARDS } from '../../shared/cards.js';

export interface InternalRoomState {
  roomCode: string;
  status: 'lobby' | 'playing' | 'finished';
  maxTurns: number;
  turnNumber: number;
  currentTurnIndex: number;
  turnPhase: TurnPhase;
  preRescuePhase: 'waiting_roll' | 'post_roll';
  lastDice: number[] | null;
  lastMoveSteps: number;
  doubleBonusRoll: boolean;
  vaultDeficit: number;
  currentSalary: number;
  players: PlayerState[];
  tiles: TileState[];
  customDistrictNames: Record<number, string>;
  news: NewsItem[];
  publicChat: ChatMessage[];
  privateWhispers: ChatMessage[];
  secretPacts: SecretPact[];
  tradeOffers: TradeOffer[];
  loans: LoanRecord[];
  activeCard: ActiveCardModal | null;
  lastAuditResult: AuditResult | null;
  rescue: RescueState | null;
  bankAuctionTileId: number | null;
  embezzleLogs: EmbezzleRecord[];
  bankerSuspicion: number;
  bankerStash: number; // Secret offshore stash only visible to Banker
  pendingSkimCount: number; // Delayed skim processed silently at round wrap
  bankerEmbezzledThisTurn: boolean;
  bankerCookedThisTurn: boolean;
  endGameAwards: EndGameAward[];
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  sound?: 'dice' | 'cash' | 'banker' | 'alarm' | 'card' | 'pop';
}

const STARTING_CASH = 2000;
const DEFAULT_MAX_TURNS = 50;
const JAIL_SENTENCE_TURNS = 3;
const BAIL_COST = 250;
const TAX_AMOUNT = 200;
const BANK_AUCTION_DIVIDEND = 120;
const DEFAMATION_FINE = 300;
const RESCUE_DURATION_MS = 45000;

const BOT_NAMES = [
  'Kurnaz Kerem',
  'Tüccar Tuna',
  'Emlakçı Ece',
  'Kulisçi Kaan',
  'Dobra Defne',
];

let idSeq = 1;
export function genId(prefix = 'id'): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeq}`;
}

export function createEmptyStats(): PlayerStats {
  return {
    totalEmbezzled: 0,
    secretSalesCount: 0,
    housesBuilt: 0,
    auditsSucceeded: 0,
    auditsAttempted: 0,
    whispersSent: 0,
    rentCollected: 0,
    rentPaid: 0,
    partnershipsFormed: 0,
  };
}

export function createRoom(
  roomCode: string,
  hostSessionId: string,
  hostName: string,
  hostAvatar?: string
): { room: InternalRoomState; host: PlayerState } {
  const host: PlayerState = {
    id: genId('p'),
    sessionId: hostSessionId,
    name: hostName.trim().slice(0, 18) || 'Oyuncu 1',
    avatar: hostAvatar && AVATARS.includes(hostAvatar) ? hostAvatar : AVATARS[0],
    color: PLAYER_COLORS[0],
    isHost: true,
    isBot: false,
    connected: true,
    cash: STARTING_CASH,
    position: 0,
    role: null,
    jailTurns: 0,
    consecutiveDoubles: 0,
    bankrupt: false,
    freeAuditUsed: false,
    stats: createEmptyStats(),
  };

  const room: InternalRoomState = {
    roomCode: roomCode.toUpperCase(),
    status: 'lobby',
    maxTurns: DEFAULT_MAX_TURNS,
    turnNumber: 1,
    currentTurnIndex: 0,
    turnPhase: 'waiting_roll',
    preRescuePhase: 'waiting_roll',
    lastDice: null,
    lastMoveSteps: 0,
    doubleBonusRoll: false,
    vaultDeficit: 0,
    currentSalary: 200,
    players: [host],
    tiles: createInitialBoard(),
    customDistrictNames: {},
    news: [],
    publicChat: [],
    privateWhispers: [],
    secretPacts: [],
    tradeOffers: [],
    loans: [],
    activeCard: null,
    lastAuditResult: null,
    rescue: null,
    bankAuctionTileId: null,
    embezzleLogs: [],
    bankerSuspicion: 0,
    bankerStash: 0,
    pendingSkimCount: 0,
    bankerEmbezzledThisTurn: false,
    bankerCookedThisTurn: false,
    endGameAwards: [],
  };

  pushNews(room, `🏛️ ${host.name} #${room.roomCode} masasını kurdu.`, 'info');
  return { room, host };
}

export function pushNews(
  room: InternalRoomState,
  text: string,
  category: NewsItem['category'] = 'info'
): void {
  room.news.unshift({
    id: genId('news'),
    turn: room.turnNumber,
    text,
    category,
    timestamp: Date.now(),
  });
  if (room.news.length > 200) {
    room.news.length = 200;
  }
}

export function joinRoom(
  room: InternalRoomState,
  sessionId: string,
  name: string,
  avatar?: string
): { ok: boolean; player?: PlayerState; error?: string; reconnected?: boolean } {
  const existing = room.players.find((p) => p.sessionId === sessionId);
  if (existing) {
    existing.connected = true;
    return { ok: true, player: existing, reconnected: true };
  }

  if (room.status !== 'lobby') {
    return { ok: false, error: 'Oyun çoktan başladı, yeni oyuncu katılamaz.' };
  }

  if (room.players.length >= 6) {
    return { ok: false, error: 'Masa dolu (en fazla 6 oyuncu).' };
  }

  const usedAvatars = new Set(room.players.map((p) => p.avatar));
  const chosenAvatar =
    avatar && AVATARS.includes(avatar) && !usedAvatars.has(avatar)
      ? avatar
      : AVATARS.find((a) => !usedAvatars.has(a)) || AVATARS[room.players.length % AVATARS.length];

  const player: PlayerState = {
    id: genId('p'),
    sessionId,
    name: name.trim().slice(0, 18) || `Oyuncu ${room.players.length + 1}`,
    avatar: chosenAvatar,
    color: PLAYER_COLORS[room.players.length % PLAYER_COLORS.length],
    isHost: false,
    isBot: false,
    connected: true,
    cash: STARTING_CASH,
    position: 0,
    role: null,
    jailTurns: 0,
    consecutiveDoubles: 0,
    bankrupt: false,
    freeAuditUsed: false,
    stats: createEmptyStats(),
  };

  room.players.push(player);
  pushNews(room, `✨ ${player.name} masaya oturdu.`, 'info');
  return { ok: true, player };
}

export function leaveRoom(
  room: InternalRoomState,
  playerId: string
): { ok: boolean; roomEmpty: boolean; sound?: ActionResult['sound'] } {
  const idx = room.players.findIndex((p) => p.id === playerId);
  if (idx === -1) {
    return { ok: false, roomEmpty: false };
  }

  const leaving = room.players[idx];

  if (room.status === 'lobby') {
    room.players.splice(idx, 1);
    pushNews(room, `🚪 ${leaving.name} lobiden ayrıldı.`, 'info');

    const remainingHumans = room.players.filter((p) => !p.isBot);
    if (remainingHumans.length === 0) {
      return { ok: true, roomEmpty: true };
    }

    if (leaving.isHost) {
      remainingHumans[0].isHost = true;
      pushNews(
        room,
        `👑 ${remainingHumans[0].name} yeni oda kurucusu oldu!`,
        'info'
      );
    }

    return { ok: true, roomEmpty: false, sound: 'pop' };
  }

  if (room.status === 'playing' && !leaving.bankrupt) {
    leaving.connected = false;
    declareBankruptcy(room, playerId);
    const remainingConnectedHumans = room.players.filter(
      (p) => !p.isBot && !p.bankrupt
    );
    const currentStatus = room.status as InternalRoomState['status'];
    return {
      ok: true,
      roomEmpty: remainingConnectedHumans.length === 0 && currentStatus !== 'finished',
      sound: 'alarm',
    };
  }

  return { ok: true, roomEmpty: false };
}

export function addBot(room: InternalRoomState, requesterId: string): ActionResult {
  const requester = room.players.find((p) => p.id === requesterId);
  if (!requester?.isHost) {
    return { ok: false, error: 'Sadece oda kurucusu bot ekleyebilir.' };
  }
  if (room.status !== 'lobby') {
    return { ok: false, error: 'Oyun başladıktan sonra bot eklenemez.' };
  }
  if (room.players.length >= 6) {
    return { ok: false, error: 'Masa dolu (maksimum 6 oyuncu).' };
  }

  const existingBotCount = room.players.filter((p) => p.isBot).length;
  const botName = BOT_NAMES[existingBotCount % BOT_NAMES.length];
  const usedAvatars = new Set(room.players.map((p) => p.avatar));
  const botAvatar =
    AVATARS.find((a) => !usedAvatars.has(a)) || AVATARS[room.players.length % AVATARS.length];

  const bot: PlayerState = {
    id: genId('bot'),
    sessionId: genId('botsess'),
    name: `${botName} (Bot)`,
    avatar: botAvatar,
    color: PLAYER_COLORS[room.players.length % PLAYER_COLORS.length],
    isHost: false,
    isBot: true,
    connected: true,
    cash: STARTING_CASH,
    position: 0,
    role: null,
    jailTurns: 0,
    consecutiveDoubles: 0,
    bankrupt: false,
    freeAuditUsed: false,
    stats: createEmptyStats(),
  };

  room.players.push(bot);
  pushNews(room, `🤖 ${bot.name} masaya katıldı.`, 'info');
  return { ok: true, sound: 'pop' };
}

export function removeBot(
  room: InternalRoomState,
  requesterId: string,
  botId: string
): ActionResult {
  const requester = room.players.find((p) => p.id === requesterId);
  if (!requester?.isHost || room.status !== 'lobby') {
    return { ok: false, error: 'Bot çıkarılamadı.' };
  }
  const idx = room.players.findIndex((p) => p.id === botId && p.isBot);
  if (idx === -1) return { ok: false, error: 'Bot bulunamadı.' };
  const [removed] = room.players.splice(idx, 1);
  pushNews(room, `🤖 ${removed.name} masadan ayrıldı.`, 'info');
  return { ok: true };
}

export function updateDistrictNames(
  room: InternalRoomState,
  requesterId: string,
  names: Record<number, string>
): ActionResult {
  const requester = room.players.find((p) => p.id === requesterId);
  if (!requester?.isHost) {
    return { ok: false, error: 'Sadece oda kurucusu semt isimlerini düzenleyebilir.' };
  }
  if (room.status !== 'lobby') {
    return { ok: false, error: 'Oyun başladıktan sonra harita değiştirilemez.' };
  }

  for (const [idStr, val] of Object.entries(names)) {
    const id = Number(idStr);
    const tile = room.tiles.find((t) => t.id === id && t.type === 'district');
    if (tile && typeof val === 'string') {
      const cleaned = val.trim().slice(0, 18);
      if (cleaned) {
        room.customDistrictNames[id] = cleaned;
        tile.name = cleaned;
      } else {
        delete room.customDistrictNames[id];
        tile.name = tile.defaultName;
      }
    }
  }
  return { ok: true };
}

export function changeAvatar(
  room: InternalRoomState,
  playerId: string,
  newAvatar: string
): ActionResult {
  if (room.status !== 'lobby') {
    return { ok: false, error: 'Avatar sadece lobide değiştirilebilir.' };
  }
  if (!AVATARS.includes(newAvatar)) {
    return { ok: false, error: 'Geçersiz avatar.' };
  }
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Oyuncu bulunamadı.' };

  const takenByOther = room.players.some(
    (p) => p.id !== playerId && p.avatar === newAvatar
  );
  if (takenByOther) {
    return { ok: false, error: 'Bu avatar başka bir oyuncu tarafından seçilmiş!' };
  }
  player.avatar = newAvatar;
  return { ok: true, sound: 'pop' };
}

export function updateGameSettings(
  room: InternalRoomState,
  requesterId: string,
  settings: { maxTurns?: number }
): ActionResult {
  const requester = room.players.find((p) => p.id === requesterId);
  if (!requester?.isHost) {
    return { ok: false, error: 'Sadece oda kurucusu oyun ayarlarını değiştirebilir.' };
  }
  if (room.status !== 'lobby') {
    return { ok: false, error: 'Oyun başladıktan sonra ayarlar değiştirilemez.' };
  }
  if (settings.maxTurns !== undefined) {
    const allowed = [0, 30, 50, 70]; // 0 = Unlimited (Son kişi kalana kadar)
    room.maxTurns = allowed.includes(settings.maxTurns) ? settings.maxTurns : DEFAULT_MAX_TURNS;
  }
  return { ok: true };
}

export function startGame(
  room: InternalRoomState,
  requesterId: string,
  deterministicRoles?: boolean
): ActionResult {
  const requester = room.players.find((p) => p.id === requesterId);
  if (!requester?.isHost) {
    return { ok: false, error: 'Oyunu sadece oda kurucusu başlatabilir.' };
  }
  if (room.status !== 'lobby') {
    return { ok: false, error: 'Oyun zaten başladı.' };
  }
  if (room.players.length < 2) {
    return { ok: false, error: 'Başlamak için en az 2 oyuncu (veya 1 bot) gerekir.' };
  }

  room.tiles = createInitialBoard(room.customDistrictNames);
  room.status = 'playing';
  room.turnNumber = 1;
  room.currentTurnIndex = 0;
  room.turnPhase = 'waiting_roll';
  room.lastDice = null;
  room.lastMoveSteps = 0;
  room.doubleBonusRoll = false;
  room.vaultDeficit = 0;
  room.currentSalary = 200;
  room.embezzleLogs = [];
  room.bankerSuspicion = 0;
  room.bankerStash = 0;
  room.pendingSkimCount = 0;
  room.bankerEmbezzledThisTurn = false;
  room.bankerCookedThisTurn = false;
  room.secretPacts = [];
  room.tradeOffers = [];
  room.loans = [];
  room.activeCard = null;
  room.lastAuditResult = null;
  room.rescue = null;
  room.bankAuctionTileId = null;
  room.endGameAwards = [];

  for (const p of room.players) {
    p.cash = STARTING_CASH;
    p.position = 0;
    p.jailTurns = 0;
    p.consecutiveDoubles = 0;
    p.bankrupt = false;
    p.freeAuditUsed = false;
    p.role = null;
    p.stats = createEmptyStats();
  }

  // Assign Banker strictly to a human player first
  const humans = room.players.filter((p) => !p.isBot);
  const bankerCandidate =
    humans.length > 0
      ? humans[deterministicRoles ? 0 : Math.floor(Math.random() * humans.length)]
      : room.players[0];
  bankerCandidate.role = 'banker';

  const otherRoles: RoleType[] = ['contractor', 'realtor', 'inspector'];
  if (!deterministicRoles) {
    for (let i = otherRoles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [otherRoles[i], otherRoles[j]] = [otherRoles[j], otherRoles[i]];
    }
  }

  const remainingPlayers = room.players.filter((p) => p.id !== bankerCandidate.id);
  remainingPlayers.forEach((p, idx) => {
    p.role = otherRoles[idx % otherRoles.length];
  });

  pushNews(
    room,
    `🎲 Karanlık Masa başladı! Roller gizlice dağıtıldı. İlk sıra: ${room.players[0].name}.`,
    'info'
  );
  return { ok: true, sound: 'pop' };
}

export function getCurrentPlayer(room: InternalRoomState): PlayerState {
  return room.players[room.currentTurnIndex];
}

export function getBanker(room: InternalRoomState): PlayerState | undefined {
  return room.players.find((p) => p.role === 'banker' && !p.bankrupt);
}

/**
 * Total spending power for a player (Banker can seamlessly draw from secret offshore stash!)
 */
export function getSpendingPower(room: InternalRoomState, player: PlayerState): number {
  return player.cash + (player.role === 'banker' ? room.bankerStash : 0);
}

/**
 * Deducts cost from player; if Banker's visible cash is short, quietly draws remainder from offshore stash.
 */
function spendFromPlayer(room: InternalRoomState, player: PlayerState, amount: number): void {
  if (player.role === 'banker' && room.bankerStash > 0 && player.cash < amount) {
    const fromStash = Math.min(room.bankerStash, amount - Math.max(0, player.cash));
    room.bankerStash -= fromStash;
    player.cash -= amount - fromStash;
    return;
  }
  player.cash -= amount;
}

export function creditRealtorCommission(
  room: InternalRoomState,
  tradeAmount: number,
  excludePlayerIds: string[] = []
): void {
  if (tradeAmount <= 0) return;
  const realtors = room.players.filter(
    (p) => p.role === 'realtor' && !p.bankrupt && !excludePlayerIds.includes(p.id)
  );
  if (realtors.length === 0) return;
  const commission = Math.max(1, Math.round(tradeAmount * 0.05));
  for (const realtor of realtors) {
    realtor.cash += commission;
    pushNews(
      room,
      `🤝 Emlakçı ${realtor.name}, masadaki ticaretten +${commission}M (%5) komisyon kazandı.`,
      'trade'
    );
  }
}

export function checkRescueNeeded(
  room: InternalRoomState,
  reason = 'Nakit bakiyesi eksiye düştü!'
): boolean {
  if (room.status !== 'playing') return false;
  if (room.rescue) {
    const p = room.players.find((pl) => pl.id === room.rescue!.playerId);
    if (!p || p.bankrupt || p.cash >= 0) {
      if (p && !p.bankrupt && p.cash >= 0) {
        pushNews(room, `🛟 ${p.name} acil kurtarmayı başarıyla tamamladı!`, 'info');
      }
      room.rescue = null;
      room.turnPhase = room.preRescuePhase;
      // Fall through to check if ANOTHER player is also negative!
    } else {
      return true;
    }
  }

  const brokePlayer = room.players.find((p) => !p.bankrupt && p.cash < 0);
  if (brokePlayer) {
    if (room.turnPhase !== 'rescue') {
      room.preRescuePhase =
        room.turnPhase === 'waiting_roll' ? 'waiting_roll' : 'post_roll';
    }
    room.turnPhase = 'rescue';
    room.rescue = {
      playerId: brokePlayer.id,
      deadline: Date.now() + RESCUE_DURATION_MS,
      reason,
    };
    pushNews(
      room,
      `🚨 ${brokePlayer.name} eksiye düştü (${brokePlayer.cash}M)! 45 saniyelik Acil Kurtarma başladı.`,
      'crisis'
    );
    return true;
  }
  return false;
}

export function payBail(room: InternalRoomState, playerId: string): ActionResult {
  if (room.status !== 'playing') return { ok: false, error: 'Oyun aktif değil.' };
  const player = getCurrentPlayer(room);
  if (player.id !== playerId) return { ok: false, error: 'Sıra sende değil.' };
  if (room.turnPhase !== 'waiting_roll') {
    return { ok: false, error: 'Kefalet sadece zar atmadan önce ödenebilir.' };
  }
  if (player.jailTurns <= 0) return { ok: false, error: 'Hapiste değilsin.' };
  if (getSpendingPower(room, player) < BAIL_COST) {
    return { ok: false, error: `Kefalet için ${BAIL_COST}M nakit gerekli.` };
  }

  spendFromPlayer(room, player, BAIL_COST);
  player.jailTurns = 0;
  pushNews(room, `🔓 ${player.name} ${BAIL_COST}M kefalet ödeyerek hapisten çıktı!`, 'info');
  return { ok: true, sound: 'cash' };
}

export function rollDice(
  room: InternalRoomState,
  playerId: string,
  fixedDice?: number | number[],
  fixedCardIndex?: number
): ActionResult {
  if (room.status !== 'playing') return { ok: false, error: 'Oyun aktif değil.' };
  if (room.rescue) return { ok: false, error: 'Önce acil kurtarma tamamlanmalı.' };
  const player = getCurrentPlayer(room);
  if (player.id !== playerId) return { ok: false, error: 'Sıra sende değil.' };
  if (room.turnPhase !== 'waiting_roll' && !(room.turnPhase === 'post_roll' && room.doubleBonusRoll)) {
    return { ok: false, error: 'Bu turda zaten zar atıldı.' };
  }

  room.activeCard = null;
  room.lastAuditResult = null;
  room.bankAuctionTileId = null;
  room.doubleBonusRoll = false;

  // Two cryptographically fair 1-6 dice by default (classic 40-tile board pacing)
  let diceValues: number[];
  if (typeof fixedDice === 'number') {
    diceValues = [fixedDice];
  } else if (Array.isArray(fixedDice) && fixedDice.length > 0) {
    diceValues = fixedDice;
  } else {
    diceValues = [randomInt(1, 7), randomInt(1, 7)];
  }

  const isDouble = diceValues.length === 2 && diceValues[0] === diceValues[1];
  room.lastDice = diceValues;

  // Jail Escape Attempt (3-turn sentence; rolling doubles escapes FREE and moves immediately!)
  if (player.jailTurns > 0) {
    player.consecutiveDoubles = 0;
    if (isDouble) {
      player.jailTurns = 0;
      const steps = diceValues.reduce((sum, v) => sum + v, 0);
      room.lastMoveSteps = steps;
      const oldPos = player.position;
      const newPos = (oldPos + steps) % BOARD_SIZE;
      const passedStart = oldPos + steps >= BOARD_SIZE;
      player.position = newPos;

      if (passedStart) {
        const salary = getSalaryForDeficit(room.vaultDeficit);
        room.currentSalary = salary;
        player.cash += salary;
        pushNews(
          room,
          `💰 ${player.name} Başlangıç noktasından geçti ve +${salary}M maaş aldı.`,
          'info'
        );
      }

      room.turnPhase = 'post_roll';
      pushNews(
        room,
        `🎲 ÇİFT ZAR (${diceValues[0]}-${diceValues[1]})! ${player.name} hapisten BEDAVA kurtuldu ve ${steps} kare ilerledi!`,
        'info'
      );
      const tile = room.tiles[newPos];
      const landingSound = resolveLanding(room, player, tile, fixedCardIndex);
      checkRescueNeeded(room, `${player.name} ödemeyi karşılayamadı!`);
      return { ok: true, sound: landingSound };
    }

    player.jailTurns -= 1;
    room.lastMoveSteps = 0;
    room.turnPhase = 'post_roll';
    pushNews(
      room,
      player.jailTurns > 0
        ? `⛓️ ${player.name} hapiste çift zar atamadı (${diceValues.join('-')}). Kalan ceza: ${player.jailTurns} tur.`
        : `🔓 ${player.name} hapiste cezasını tamamladı (${diceValues.join('-')}) — gelecek tur özgür!`,
      'info'
    );
    return { ok: true, sound: 'pop' };
  }

  // 3 consecutive doubles -> straight to Jail!
  if (isDouble) {
    player.consecutiveDoubles += 1;
    if (player.consecutiveDoubles >= 3) {
      player.consecutiveDoubles = 0;
      player.position = JAIL_TILE_ID;
      player.jailTurns = JAIL_SENTENCE_TURNS;
      room.lastMoveSteps = 0;
      room.doubleBonusRoll = false;
      room.turnPhase = 'post_roll';
      pushNews(
        room,
        `🚨 ${player.name} üst üste 3 kez çift (${diceValues[0]}-${diceValues[1]}) attı ve doğrudan ${JAIL_SENTENCE_TURNS} turluğuna Hapse gönderildi!`,
        'crisis'
      );
      return { ok: true, sound: 'alarm' };
    }
  } else {
    player.consecutiveDoubles = 0;
  }

  const steps = diceValues.reduce((sum, v) => sum + v, 0);
  room.lastMoveSteps = steps;

  const oldPos = player.position;
  const newPos = (oldPos + steps) % BOARD_SIZE;
  const passedStart = oldPos + steps >= BOARD_SIZE;
  player.position = newPos;

  if (passedStart) {
    const salary = getSalaryForDeficit(room.vaultDeficit);
    room.currentSalary = salary;
    player.cash += salary;
    pushNews(
      room,
      `💰 ${player.name} Başlangıç noktasından geçti ve +${salary}M maaş aldı.`,
      'info'
    );
  }

  room.turnPhase = 'post_roll';
  const tile = room.tiles[newPos];
  const landingSound = resolveLanding(room, player, tile, fixedCardIndex);

  // Grant bonus roll on 1st or 2nd double as long as player wasn't sent to Jail
  if (isDouble && player.jailTurns === 0 && !player.bankrupt) {
    room.doubleBonusRoll = true;
    pushNews(
      room,
      `🎲 ÇİFT ZAR (${diceValues[0]}-${diceValues[1]})! ${player.name} bir kez daha zar atabilir (${player.consecutiveDoubles}/3).`,
      'info'
    );
  } else if (player.jailTurns > 0) {
    player.consecutiveDoubles = 0;
    room.doubleBonusRoll = false;
  }

  checkRescueNeeded(room, `${player.name} ödemeyi karşılayamadı!`);

  return { ok: true, sound: landingSound };
}

function resolveLanding(
  room: InternalRoomState,
  player: PlayerState,
  tile: TileState,
  fixedCardIndex?: number
): ActionResult['sound'] {
  switch (tile.type) {
    case 'start':
      pushNews(room, `🏁 ${player.name} Başlangıç karesine indi.`, 'info');
      return 'dice';

    case 'district':
    case 'transit': {
      if (tile.owners.length === 0) {
        pushNews(
          room,
          `📍 ${player.name} sahipsiz ${tile.name} karesine geldi (${tile.price}M).`,
          'info'
        );
        return 'dice';
      }
      const isOwner = tile.owners.some((o) => o.playerId === player.id);
      if (isOwner) {
        pushNews(
          room,
          `🏠 ${player.name} kendi hissedarı olduğu ${tile.name} karesinde dinleniyor.`,
          'info'
        );
        return 'dice';
      }

      const rent = calculateTileRent(tile, room.tiles);

      let distributed = 0;
      let totalPaidByPlayer = 0;
      let waivedAny = false;
      const splitDetails: string[] = [];

      tile.owners.forEach((holding, idx) => {
        const owner = room.players.find((p) => p.id === holding.playerId);
        if (!owner) return;
        const shareAmt =
          idx === tile.owners.length - 1
            ? rent - distributed
            : Math.round((rent * holding.percentage) / 100);
        distributed += shareAmt;

        // Check active 1-time rent waiver secret pact between landing player and this owner
        const waiverPact = room.secretPacts.find(
          (pact) =>
            pact.type === 'rent_waiver' &&
            pact.status === 'active' &&
            pact.remainingUses > 0 &&
            pact.fromPlayerId === player.id &&
            pact.toPlayerId === owner.id
        );
        if (waiverPact) {
          waiverPact.remainingUses -= 1;
          waiverPact.status = 'used';
          waivedAny = true;
          splitDetails.push(`${owner.name} (Muaf!)`);
          return;
        }

        totalPaidByPlayer += shareAmt;
        owner.cash += shareAmt;
        owner.stats.rentCollected += shareAmt;
        splitDetails.push(`${owner.name} (+${shareAmt}M)`);
      });

      if (totalPaidByPlayer > 0) {
        player.cash -= totalPaidByPlayer;
        player.stats.rentPaid += totalPaidByPlayer;
      }

      if (waivedAny && totalPaidByPlayer === 0) {
        pushNews(
          room,
          `🤝 Gizli bir kira anlaşması devreye girdi! ${player.name}, ${tile.name} için kira ödemedi.`,
          'secret'
        );
      } else {
        pushNews(
          room,
          `💸 ${player.name}, ${tile.name} için ${totalPaidByPlayer}M kira ödedi → ${splitDetails.join(', ')}.`,
          'trade'
        );
      }
      return 'cash';
    }

    case 'opportunity':
      return drawAndApplyCard(room, player, 'opportunity', fixedCardIndex);

    case 'crisis':
      return drawAndApplyCard(room, player, 'crisis', fixedCardIndex);

    case 'jail':
      player.jailTurns = JAIL_SENTENCE_TURNS;
      pushNews(
        room,
        `⛓️ ${player.name} Hapis karesine düştü! ${JAIL_SENTENCE_TURNS} tur bekleyecek, çift zar atarak bedava çıkabilir veya ${BAIL_COST}M kefalet ödeyebilir.`,
        'crisis'
      );
      return 'alarm';

    case 'bank_auction': {
      player.cash += BANK_AUCTION_DIVIDEND;
      const unowned = room.tiles.filter(
        (t) => (t.type === 'district' || t.type === 'transit') && t.owners.length === 0
      );
      if (unowned.length > 0) {
        const chosen = unowned[Math.floor(Math.random() * unowned.length)];
        room.bankAuctionTileId = chosen.id;
        pushNews(
          room,
          `🏛️ ${player.name} Banka/İhale karesinde +${BANK_AUCTION_DIVIDEND}M temettü aldı ve ${chosen.name} için %20 indirimli ihale fırsatı açıldı!`,
          'info'
        );
      } else {
        pushNews(
          room,
          `🏛️ ${player.name} Banka/İhale karesinden +${BANK_AUCTION_DIVIDEND}M temettü aldı.`,
          'info'
        );
      }
      return 'cash';
    }

    case 'tax':
      player.cash -= TAX_AMOUNT;
      pushNews(
        room,
        `🧾 ${player.name} Vergi karesinde belediyeye ${TAX_AMOUNT}M vergi ödedi.`,
        'crisis'
      );
      return 'cash';
  }
}

export function drawAndApplyCard(
  room: InternalRoomState,
  player: PlayerState,
  deck: 'opportunity' | 'crisis',
  fixedCardIndex?: number
): ActionResult['sound'] {
  const pool = deck === 'opportunity' ? OPPORTUNITY_CARDS : CRISIS_CARDS;
  const idx =
    fixedCardIndex !== undefined
      ? Math.abs(fixedCardIndex) % pool.length
      : Math.floor(Math.random() * pool.length);
  const card: CardDefinition = pool[idx];

  let summary = '';

  switch (card.effectType) {
    case 'gain_cash': {
      const amt = card.amount || 0;
      player.cash += amt;
      summary = `+${amt}M nakit kazandın.`;
      break;
    }
    case 'lose_cash': {
      const amt = card.amount || 0;
      player.cash -= amt;
      summary = `-${amt}M ödeme yaptın.`;
      break;
    }
    case 'pay_per_house': {
      const perHouse = card.amount || 70;
      const minFloor = perHouse >= 80 ? 140 : 120;
      const myHouses = room.tiles.reduce((acc, t) => {
        const owns = t.owners.some((o) => o.playerId === player.id);
        return owns ? acc + t.houses : acc;
      }, 0);
      const total = Math.max(minFloor, myHouses * perHouse);
      player.cash -= total;
      summary = `${myHouses} yapı için -${total}M ceza/masraf ödendi.`;
      break;
    }
    case 'gain_per_property': {
      const perProp = card.amount || 65;
      const count = room.tiles.filter((t) =>
        t.owners.some((o) => o.playerId === player.id)
      ).length;
      const total = Math.max(perProp * 2, count * perProp);
      player.cash += total;
      summary = `${count} tapu için +${total}M teşvik alındı.`;
      break;
    }
    case 'go_to_start': {
      player.position = 0;
      const salary = getSalaryForDeficit(room.vaultDeficit);
      player.cash += salary;
      summary = `Başlangıç karesine ışınlandın ve +${salary}M maaş aldın.`;
      break;
    }
    case 'go_to_jail': {
      player.position = JAIL_TILE_ID;
      player.jailTurns = JAIL_SENTENCE_TURNS;
      summary = `Doğrudan Hapis karesine gönderildin (${JAIL_SENTENCE_TURNS} tur, çift zarla bedava çıkış veya ${BAIL_COST}M kefalet)!`;
      break;
    }
    case 'move_steps': {
      const delta = card.amount || 2;
      player.position = (player.position + delta + BOARD_SIZE) % BOARD_SIZE;
      if (delta > 0) {
        player.cash += 90;
        summary = `${delta} kare ileri gidildi (${room.tiles[player.position].name}) ve +90M prim alındı.`;
      } else {
        player.cash -= 90;
        summary = `${Math.abs(delta)} kare geri gidildi (${room.tiles[player.position].name}) ve -90M masraf ödendi.`;
      }
      break;
    }
    case 'collect_from_all': {
      const each = card.amount || 25;
      const others = room.players.filter((p) => !p.bankrupt && p.id !== player.id);
      let gained = 0;
      for (const other of others) {
        other.cash -= each;
        gained += each;
      }
      player.cash += gained;
      summary = `Diğer oyunculardan toplam +${gained}M toplandı.`;
      break;
    }
    case 'pay_to_all': {
      const each = card.amount || 25;
      const others = room.players.filter((p) => !p.bankrupt && p.id !== player.id);
      const total = each * others.length;
      player.cash -= total;
      for (const other of others) {
        other.cash += each;
      }
      summary = `Diğer oyunculara toplam -${total}M dağıtıldı.`;
      break;
    }
    case 'free_house': {
      const candidates = room.tiles.filter(
        (t) =>
          t.type === 'district' &&
          t.houses < 4 &&
          t.owners.some((o) => o.playerId === player.id)
      );
      if (candidates.length > 0) {
        const picked = candidates[0];
        picked.houses += 1;
        player.stats.housesBuilt += 1;
        summary = `${picked.name} arsana ücretsiz 1 ev dikildi!`;
      } else {
        const fallback = card.amount || 80;
        player.cash += fallback;
        summary = `Uygun arsan olmadığı için +${fallback}M nakit destek aldın.`;
      }
      break;
    }
    case 'audit_hint': {
      const amt = card.amount || 0;
      player.cash += amt;
      const recentEmbezzle = room.embezzleLogs.some(
        (e) => room.turnNumber - e.turn <= 3
      );
      const hintText = recentEmbezzle
        ? 'Kasa kayıtlarında son 3 turda şüpheli bir açık tespit edildi!'
        : 'Son 3 turda kasa kayıtları şimdilik olağan görünüyor.';
      summary = `${amt >= 0 ? `+${amt}M` : `${amt}M`} • Kulis Notu: ${hintText}`;
      break;
    }
    case 'vault_relief': {
      const amt = card.amount || 160;
      player.cash += amt;
      room.vaultDeficit = Math.max(0, room.vaultDeficit - 80);
      room.currentSalary = getSalaryForDeficit(room.vaultDeficit);
      summary = `+${amt}M ödül alındı ve kasa açığı 80M azaltıldı!`;
      break;
    }
  }

  room.activeCard = {
    card,
    playerId: player.id,
    playerName: player.name,
    effectSummary: summary,
  };

  pushNews(
    room,
    `${deck === 'opportunity' ? '🍀 Fırsat' : '⚡ Kriz'} (${player.name}): ${card.title} — ${summary}`,
    deck === 'opportunity' ? 'card' : 'crisis'
  );

  return 'card';
}

export function buyTile(
  room: InternalRoomState,
  playerId: string,
  tileId: number,
  isAuction = false
): ActionResult {
  if (room.status !== 'playing' || room.rescue) {
    return { ok: false, error: 'Şu an satın alma yapılamaz.' };
  }
  const player = getCurrentPlayer(room);
  if (player.id !== playerId) return { ok: false, error: 'Sıra sende değil.' };
  if (room.turnPhase !== 'post_roll') {
    return { ok: false, error: 'Önce zar atmalısın.' };
  }

  const tile = room.tiles.find((t) => t.id === tileId);
  if (!tile || !tile.price || (tile.type !== 'district' && tile.type !== 'transit')) {
    return { ok: false, error: 'Bu kare satın alınamaz.' };
  }
  if (tile.owners.length > 0) {
    return { ok: false, error: 'Bu mülk zaten satılmış.' };
  }

  if (isAuction) {
    if (room.bankAuctionTileId !== tileId) {
      return { ok: false, error: 'Bu mülk şu an ihalede değil.' };
    }
  } else if (player.position !== tileId) {
    return { ok: false, error: 'Sadece üzerinde durduğun mülkü satın alabilirsin.' };
  }

  const cost = isAuction ? Math.round(tile.price * 0.8) : tile.price;
  if (getSpendingPower(room, player) < cost) {
    return { ok: false, error: `Yetersiz bakiye (${cost}M gerekli).` };
  }

  spendFromPlayer(room, player, cost);
  tile.owners = [{ playerId: player.id, percentage: 100 }];
  if (isAuction) {
    room.bankAuctionTileId = null;
  }

  pushNews(
    room,
    `🏷️ ${player.name}, ${tile.name} tapusunu ${cost}M karşılığında satın aldı${isAuction ? ' (İhale %20 indirimli)' : ''}.`,
    'trade'
  );
  return { ok: true, sound: 'cash' };
}

export function buildHouse(
  room: InternalRoomState,
  playerId: string,
  tileId: number
): ActionResult {
  if (room.status !== 'playing' || room.rescue) {
    return { ok: false, error: 'Şu an ev dikilemez.' };
  }
  const tile = room.tiles.find((t) => t.id === tileId);
  if (!tile || tile.type !== 'district' || !tile.houseCost) {
    return { ok: false, error: 'Bu kareye ev dikilemez.' };
  }
  if (tile.houses >= MAX_BUILDING_LEVEL) {
    return { ok: false, error: 'Bu arsada zaten Otel (maksimum yapı) kurulu!' };
  }
  const buildCheck = canBuildHouseOnTile(tile, room.tiles, playerId);
  if (!buildCheck.allowed) {
    return {
      ok: false,
      error: buildCheck.reason || 'Bu arsaya şu an inşaat yapılamaz.',
    };
  }

  const isHotel = tile.houses === 4;
  const totalBuildCost = getNextBuildCost(tile);

  const payments: { player: PlayerState; cost: number }[] = [];
  for (const holding of tile.owners) {
    const owner = room.players.find((p) => p.id === holding.playerId);
    if (!owner || owner.bankrupt) continue;
    const rawShareCost = Math.round((totalBuildCost * holding.percentage) / 100);
    const finalCost =
      owner.role === 'contractor'
        ? Math.round(rawShareCost * 0.85)
        : rawShareCost;
    if (getSpendingPower(room, owner) < finalCost) {
      return {
        ok: false,
        error: `${owner.name} ${isHotel ? 'otel' : 'ev'} inşaat payı (${finalCost}M) için yeterli nakde sahip değil.`,
      };
    }
    payments.push({ player: owner, cost: finalCost });
  }

  for (const pay of payments) {
    spendFromPlayer(room, pay.player, pay.cost);
  }

  tile.houses += 1;
  const initiator = room.players.find((p) => p.id === playerId);
  if (initiator) initiator.stats.housesBuilt += 1;

  const splitNote = payments.map((p) => `${p.player.name} -${p.cost}M`).join(', ');
  pushNews(
    room,
    isHotel
      ? `🏨 ${tile.name} arsasına LÜKS OTEL dikildi! (${splitNote})`
      : `🏗️ ${tile.name} arsasına ${tile.houses}. ev dikildi! (${splitNote})`,
    'trade'
  );
  return { ok: true, sound: 'cash' };
}

export function proposePartnership(
  room: InternalRoomState,
  fromPlayerId: string,
  toPlayerId: string,
  tileId: number,
  targetShare: number,
  customPrice?: number
): ActionResult {
  if (room.status !== 'playing' || room.rescue) {
    return { ok: false, error: 'Şu an ortaklık teklif edilemez.' };
  }
  if (fromPlayerId === toPlayerId) {
    return { ok: false, error: 'Kendine ortaklık teklif edemezsin.' };
  }
  const from = room.players.find((p) => p.id === fromPlayerId && !p.bankrupt);
  const to = room.players.find((p) => p.id === toPlayerId && !p.bankrupt);
  if (!from || !to) return { ok: false, error: 'Oyuncu bulunamadı.' };

  const tile = room.tiles.find((t) => t.id === tileId);
  if (!tile || !tile.price || (tile.type !== 'district' && tile.type !== 'transit')) {
    return { ok: false, error: 'Bu karede ortaklık kurulamaz.' };
  }

  const share = Math.round(targetShare);
  if (share < 10 || share > 90) {
    return { ok: false, error: 'Hisse oranı %10 ile %90 arasında olmalıdır.' };
  }

  // Case 1: Unowned tile that current player is standing on
  if (tile.owners.length === 0) {
    const current = getCurrentPlayer(room);
    if (current.id !== fromPlayerId || from.position !== tileId || room.turnPhase !== 'post_roll') {
      return {
        ok: false,
        error: 'Sahipsiz bir arsada ortak alım teklifi için üzerinde duruyor olmalısın.',
      };
    }
    const targetCost = Math.round((tile.price * share) / 100);
    const initiatorCost = tile.price - targetCost;
    if (from.cash < initiatorCost) {
      return { ok: false, error: `Kendi payın (${initiatorCost}M) için nakdin yetersiz.` };
    }

    const offer: TradeOffer = {
      id: genId('offer'),
      type: 'partnership_buy',
      fromPlayerId,
      toPlayerId,
      tileId,
      offeredShare: share,
      price: targetCost,
      createdAt: Date.now(),
      status: 'pending',
    };
    room.tradeOffers.push(offer);
    pushNews(
      room,
      `🤝 ${from.name}, ${to.name} oyuncusuna ${tile.name} için %${100 - share}/%${share} ortak alım teklif etti.`,
      'trade'
    );
    return { ok: true, sound: 'pop' };
  }

  // Case 2: Existing owned tile — initiator sells part of their own share
  const myHolding = tile.owners.find((o) => o.playerId === fromPlayerId);
  if (!myHolding) {
    return { ok: false, error: 'Bu mülkte hissen yok.' };
  }
  if (myHolding.percentage <= share) {
    return {
      ok: false,
      error: `Ortaklık için elindeki histen (%${myHolding.percentage}) daha küçük bir oran teklif etmelisin.`,
    };
  }

  const price =
    customPrice !== undefined && customPrice > 0
      ? Math.round(customPrice)
      : Math.round((tile.price * share) / 100);

  const offer: TradeOffer = {
    id: genId('offer'),
    type: 'partnership_existing',
    fromPlayerId,
    toPlayerId,
    tileId,
    offeredShare: share,
    price,
    createdAt: Date.now(),
    status: 'pending',
  };
  room.tradeOffers.push(offer);
  pushNews(
    room,
    `🤝 ${from.name}, ${tile.name} mülkünün %${share} hissesini ${to.name} oyuncusuna ${price}M karşılığında teklif etti.`,
    'trade'
  );
  return { ok: true, sound: 'pop' };
}

export function proposeSecretSale(
  room: InternalRoomState,
  fromPlayerId: string,
  toPlayerId: string,
  tileId: number,
  price: number
): ActionResult {
  if (room.status !== 'playing') {
    return { ok: false, error: 'Oyun aktif değil.' };
  }
  if (fromPlayerId === toPlayerId) {
    return { ok: false, error: 'Kendine gizli satış yapamazsın.' };
  }
  const from = room.players.find((p) => p.id === fromPlayerId && !p.bankrupt);
  const to = room.players.find((p) => p.id === toPlayerId && !p.bankrupt);
  if (!from || !to) return { ok: false, error: 'Oyuncu bulunamadı.' };

  const tile = room.tiles.find((t) => t.id === tileId);
  if (!tile || tile.owners.length < 2) {
    return {
      ok: false,
      error: 'Gizli satış (ihanet) sadece ortaklı bir mülkte yapılabilir.',
    };
  }

  const myHolding = tile.owners.find((o) => o.playerId === fromPlayerId);
  if (!myHolding) {
    return { ok: false, error: 'Bu mülkte hissen bulunmuyor.' };
  }

  const targetAlreadyOwner = tile.owners.some((o) => o.playerId === toPlayerId);
  if (targetAlreadyOwner) {
    return {
      ok: false,
      error: 'Gizli satış mevcut ortağa değil, 3. bir oyuncuya yapılabilir.',
    };
  }

  const cleanPrice = Math.max(10, Math.round(price));
  const offer: TradeOffer = {
    id: genId('secret'),
    type: 'secret_sale',
    fromPlayerId,
    toPlayerId,
    tileId,
    offeredShare: myHolding.percentage,
    price: cleanPrice,
    createdAt: Date.now(),
    status: 'pending',
  };
  room.tradeOffers.push(offer);
  // Deliberately NO public news until accepted, and even then anonymous!
  return { ok: true, sound: 'banker' };
}

/**
 * Seller offers their ENTIRE holding on a tile to another player at any custom price.
 * Works BOTH during normal play AND during 45s Emergency Rescue!
 */
export function proposeFullSale(
  room: InternalRoomState,
  fromPlayerId: string,
  toPlayerId: string,
  tileId: number,
  price: number
): ActionResult {
  if (room.status !== 'playing') {
    return { ok: false, error: 'Oyun aktif değil.' };
  }
  if (fromPlayerId === toPlayerId) {
    return { ok: false, error: 'Kendine satış teklif edemezsin.' };
  }
  const from = room.players.find((p) => p.id === fromPlayerId && !p.bankrupt);
  const to = room.players.find((p) => p.id === toPlayerId && !p.bankrupt);
  if (!from || !to) return { ok: false, error: 'Oyuncu bulunamadı.' };

  const tile = room.tiles.find((t) => t.id === tileId);
  if (!tile || (tile.type !== 'district' && tile.type !== 'transit')) {
    return { ok: false, error: 'Bu kare satılamaz.' };
  }
  const myHolding = tile.owners.find((o) => o.playerId === fromPlayerId);
  if (!myHolding) {
    return { ok: false, error: 'Bu mülkte hissen bulunmuyor.' };
  }

  const cleanPrice = Math.max(10, Math.min(5000, Math.round(price)));
  const offer: TradeOffer = {
    id: genId('sale'),
    type: 'full_sale',
    fromPlayerId,
    toPlayerId,
    tileId,
    offeredShare: myHolding.percentage,
    price: cleanPrice,
    createdAt: Date.now(),
    status: 'pending',
  };
  room.tradeOffers.push(offer);
  pushNews(
    room,
    `🏷️ ${from.name}, ${tile.name} (%${myHolding.percentage} hisse) tapusunu ${to.name} oyuncusuna ${cleanPrice}M karşılığında satmayı teklif etti.`,
    'trade'
  );
  return { ok: true, sound: 'pop' };
}

/**
 * Buyer offers a custom price to purchase another player's ENTIRE holding on a tile.
 * Works BOTH during normal play AND during 45s Emergency Rescue!
 */
export function proposeBuyRequest(
  room: InternalRoomState,
  fromPlayerId: string,
  toPlayerId: string,
  tileId: number,
  price: number
): ActionResult {
  if (room.status !== 'playing') {
    return { ok: false, error: 'Oyun aktif değil.' };
  }
  if (fromPlayerId === toPlayerId) {
    return { ok: false, error: 'Kendi tapuna teklif gönderemezsin.' };
  }
  const buyer = room.players.find((p) => p.id === fromPlayerId && !p.bankrupt);
  const seller = room.players.find((p) => p.id === toPlayerId && !p.bankrupt);
  if (!buyer || !seller) return { ok: false, error: 'Oyuncu bulunamadı.' };

  const tile = room.tiles.find((t) => t.id === tileId);
  if (!tile || (tile.type !== 'district' && tile.type !== 'transit')) {
    return { ok: false, error: 'Bu kare için satın alma teklifi yapılamaz.' };
  }
  const targetHolding = tile.owners.find((o) => o.playerId === toPlayerId);
  if (!targetHolding) {
    return { ok: false, error: 'Seçilen oyuncunun bu mülkte hissesi yok.' };
  }

  const cleanPrice = Math.max(10, Math.min(5000, Math.round(price)));
  if (getSpendingPower(room, buyer) < cleanPrice) {
    return { ok: false, error: `Bu teklif için yeterli bakiyen yok (${cleanPrice}M).` };
  }

  const offer: TradeOffer = {
    id: genId('buyreq'),
    type: 'buy_request',
    fromPlayerId,
    toPlayerId,
    tileId,
    offeredShare: targetHolding.percentage,
    price: cleanPrice,
    createdAt: Date.now(),
    status: 'pending',
  };
  room.tradeOffers.push(offer);
  pushNews(
    room,
    `💰 ${buyer.name}, ${seller.name} oyuncusunun ${tile.name} (%${targetHolding.percentage} hisse) tapusu için ${cleanPrice}M satın alma teklifi sundu!`,
    'trade'
  );
  return { ok: true, sound: 'pop' };
}

export function respondTradeOffer(
  room: InternalRoomState,
  playerId: string,
  offerId: string,
  accept: boolean
): ActionResult {
  const offer = room.tradeOffers.find((o) => o.id === offerId);
  if (!offer || offer.status !== 'pending') {
    return { ok: false, error: 'Teklif artık geçerli değil.' };
  }
  if (offer.toPlayerId !== playerId) {
    return { ok: false, error: 'Bu teklife sadece alıcı yanıt verebilir.' };
  }

  const from = room.players.find((p) => p.id === offer.fromPlayerId && !p.bankrupt);
  const to = room.players.find((p) => p.id === offer.toPlayerId && !p.bankrupt);
  const tile = room.tiles.find((t) => t.id === offer.tileId);

  if (!accept) {
    offer.status = 'rejected';
    if (offer.type !== 'secret_sale' && from && to && tile) {
      const label =
        offer.type === 'full_sale'
          ? 'tam satış teklifini'
          : offer.type === 'buy_request'
          ? 'satın alma teklifini'
          : 'ortaklık teklifini';
      pushNews(
        room,
        `❌ ${to.name}, ${from.name} oyuncusunun ${tile.name} ${label} reddetti.`,
        'trade'
      );
    }
    return { ok: true, sound: 'pop' };
  }

  if (!from || !to || !tile || !tile.price) {
    offer.status = 'expired';
    return { ok: false, error: 'İşlem artık geçerli değil.' };
  }

  if (offer.type === 'partnership_buy') {
    if (tile.owners.length > 0) {
      offer.status = 'expired';
      return { ok: false, error: 'Bu mülk zaten satın alındı.' };
    }
    const targetCost = offer.price;
    const initiatorCost = tile.price - targetCost;
    if (from.cash < initiatorCost || to.cash < targetCost) {
      return { ok: false, error: 'Taraflardan birinin nakdi yetersiz.' };
    }
    from.cash -= initiatorCost;
    to.cash -= targetCost;
    tile.owners = [
      { playerId: from.id, percentage: 100 - offer.offeredShare },
      { playerId: to.id, percentage: offer.offeredShare },
    ];
    from.stats.partnershipsFormed += 1;
    to.stats.partnershipsFormed += 1;
    offer.status = 'accepted';

    pushNews(
      room,
      `🤝 ${from.name} (%${100 - offer.offeredShare}) ve ${to.name} (%${offer.offeredShare}), ${tile.name} mülkünü ortak satın aldı!`,
      'trade'
    );
    creditRealtorCommission(room, tile.price, []);
    return { ok: true, sound: 'cash' };
  }

  if (offer.type === 'partnership_existing') {
    const fromHolding = tile.owners.find((o) => o.playerId === from.id);
    if (!fromHolding || fromHolding.percentage <= offer.offeredShare) {
      offer.status = 'expired';
      return { ok: false, error: 'Satıcının yeterli hissesi kalmadı.' };
    }
    if (to.cash < offer.price) {
      return { ok: false, error: `Yetersiz bakiye (${offer.price}M gerekli).` };
    }
    to.cash -= offer.price;
    from.cash += offer.price;
    fromHolding.percentage -= offer.offeredShare;
    const toHolding = tile.owners.find((o) => o.playerId === to.id);
    if (toHolding) {
      toHolding.percentage += offer.offeredShare;
    } else {
      tile.owners.push({ playerId: to.id, percentage: offer.offeredShare });
    }
    from.stats.partnershipsFormed += 1;
    to.stats.partnershipsFormed += 1;
    offer.status = 'accepted';

    pushNews(
      room,
      `🤝 ${to.name}, ${from.name} oyuncusundan ${tile.name} için %${offer.offeredShare} hisse (${offer.price}M) aldı!`,
      'trade'
    );
    creditRealtorCommission(room, offer.price, []);
    checkRescueNeeded(room);
    return { ok: true, sound: 'cash' };
  }

  if (offer.type === 'full_sale') {
    const sellerHolding = tile.owners.find((o) => o.playerId === from.id);
    if (!sellerHolding) {
      offer.status = 'expired';
      return { ok: false, error: 'Satıcının bu mülkte hissesi kalmadı.' };
    }
    if (getSpendingPower(room, to) < offer.price) {
      return { ok: false, error: `Yetersiz bakiye (${offer.price}M gerekli).` };
    }

    spendFromPlayer(room, to, offer.price);
    from.cash += offer.price;
    const pct = sellerHolding.percentage;
    tile.owners = tile.owners.filter((o) => o.playerId !== from.id);
    const existingBuyer = tile.owners.find((o) => o.playerId === to.id);
    if (existingBuyer) {
      existingBuyer.percentage += pct;
    } else {
      tile.owners.push({ playerId: to.id, percentage: pct });
    }
    offer.status = 'accepted';

    // Expire any other pending offers involving the seller's now-transferred share on this tile
    for (const other of room.tradeOffers) {
      if (
        other.id !== offer.id &&
        other.status === 'pending' &&
        other.tileId === tile.id &&
        ((other.type !== 'buy_request' && other.fromPlayerId === from.id) ||
          (other.type === 'buy_request' && other.toPlayerId === from.id))
      ) {
        other.status = 'expired';
      }
    }

    pushNews(
      room,
      `🏷️ ${to.name}, ${from.name} oyuncusundan ${tile.name} (%${pct} hisse) tapusunu ${offer.price}M karşılığında tamamen satın aldı!`,
      'trade'
    );
    creditRealtorCommission(room, offer.price, []);
    checkRescueNeeded(room);
    return { ok: true, sound: 'cash' };
  }

  if (offer.type === 'buy_request') {
    // from = Buyer, to = Seller (Owner)
    const sellerHolding = tile.owners.find((o) => o.playerId === to.id);
    if (!sellerHolding) {
      offer.status = 'expired';
      return { ok: false, error: 'Bu mülkte artık hissen kalmadı.' };
    }
    if (getSpendingPower(room, from) < offer.price) {
      offer.status = 'expired';
      return { ok: false, error: `Alıcının (${from.name}) bakiyesi artık yetersiz.` };
    }

    spendFromPlayer(room, from, offer.price);
    to.cash += offer.price;
    const pct = sellerHolding.percentage;
    tile.owners = tile.owners.filter((o) => o.playerId !== to.id);
    const existingBuyer = tile.owners.find((o) => o.playerId === from.id);
    if (existingBuyer) {
      existingBuyer.percentage += pct;
    } else {
      tile.owners.push({ playerId: from.id, percentage: pct });
    }
    offer.status = 'accepted';

    // Expire any other pending offers involving the seller's now-transferred share on this tile
    for (const other of room.tradeOffers) {
      if (
        other.id !== offer.id &&
        other.status === 'pending' &&
        other.tileId === tile.id &&
        ((other.type !== 'buy_request' && other.fromPlayerId === to.id) ||
          (other.type === 'buy_request' && other.toPlayerId === to.id))
      ) {
        other.status = 'expired';
      }
    }

    pushNews(
      room,
      `💰 ${from.name}, ${to.name} oyuncusunun ${tile.name} (%${pct} hisse) tapusunu ${offer.price}M karşılığında satın aldı!`,
      'trade'
    );
    creditRealtorCommission(room, offer.price, []);
    checkRescueNeeded(room);
    return { ok: true, sound: 'cash' };
  }

  // Secret Sale (Betrayal!)
  const fromHolding = tile.owners.find((o) => o.playerId === from.id);
  if (!fromHolding) {
    offer.status = 'expired';
    return { ok: false, error: 'Satıcının bu mülkte hissesi kalmadı.' };
  }
  if (to.cash < offer.price) {
    return { ok: false, error: `Yetersiz bakiye (${offer.price}M gerekli).` };
  }

  to.cash -= offer.price;
  from.cash += offer.price;
  const pct = fromHolding.percentage;
  tile.owners = tile.owners.filter((o) => o.playerId !== from.id);
  const existingTo = tile.owners.find((o) => o.playerId === to.id);
  if (existingTo) {
    existingTo.percentage += pct;
  } else {
    tile.owners.push({ playerId: to.id, percentage: pct });
  }

  from.stats.secretSalesCount += 1;
  offer.status = 'accepted';

  // Strictly anonymous news item!
  pushNews(room, '🤫 Bir hissede gizli el değişimi oldu!', 'secret');
  creditRealtorCommission(room, offer.price, []);
  checkRescueNeeded(room);
  return { ok: true, sound: 'banker' };
}

export function bankerEmbezzle(
  room: InternalRoomState,
  playerId: string,
  modeOrAmount: 'small' | 'large' | 'skim' | 50 | 100
): ActionResult {
  if (room.status !== 'playing') return { ok: false, error: 'Oyun aktif değil.' };
  const player = room.players.find((p) => p.id === playerId && !p.bankrupt);
  if (!player || player.role !== 'banker') {
    return { ok: false, error: 'Bu işlem sadece Bankacıya özeldir.' };
  }
  if (room.bankerEmbezzledThisTurn) {
    return { ok: false, error: 'Bu turda zaten gizli bir operasyon yaptın.' };
  }

  const kind: EmbezzleRecord['kind'] =
    modeOrAmount === 'skim'
      ? 'skim'
      : modeOrAmount === 'large' || modeOrAmount === 100
      ? 'large'
      : 'small';

  let stolenAmount = 0;

  // Stolen funds go into the Banker's SECRET OFFSHORE STASH (bankerStash) — NOT visible public cash!
  // And vault salary drop is revealed silently at round wrap (not the exact millisecond of stealing!)
  if (kind === 'small') {
    stolenAmount = 80;
    room.bankerStash += 80;
    room.vaultDeficit += 80;
    room.bankerSuspicion = Math.min(100, room.bankerSuspicion + 10);
  } else if (kind === 'large') {
    stolenAmount = modeOrAmount === 100 ? 100 : 200;
    room.bankerStash += stolenAmount;
    room.vaultDeficit += stolenAmount;
    room.bankerSuspicion = Math.min(100, room.bankerSuspicion + 28);
  } else {
    // Gizli Komisyon Tırtıkla: queued silently for round-end settlement so nobody knows the exact click time!
    const others = room.players.filter((p) => !p.bankrupt && p.id !== player.id);
    if (others.length === 0) {
      return { ok: false, error: 'Komisyon kesilecek başka oyuncu yok.' };
    }
    const perPlayer = 30;
    stolenAmount = others.length * perPlayer;
    room.bankerStash += stolenAmount;
    room.pendingSkimCount += 1;
    room.vaultDeficit += 40;
    room.bankerSuspicion = Math.min(100, room.bankerSuspicion + 18);
  }

  player.stats.totalEmbezzled += stolenAmount;
  room.bankerEmbezzledThisTurn = true;
  room.embezzleLogs.push({
    id: genId('emb'),
    turn: room.turnNumber,
    amount: stolenAmount,
    bankerId: player.id,
    kind,
  });

  return { ok: true, sound: 'banker' };
}

export function bankerLaunderStash(
  room: InternalRoomState,
  playerId: string,
  amount = 50
): ActionResult {
  if (room.status !== 'playing') return { ok: false, error: 'Oyun aktif değil.' };
  const player = room.players.find((p) => p.id === playerId && !p.bankrupt);
  if (!player || player.role !== 'banker') {
    return { ok: false, error: 'Bu işlem sadece Bankacıya özeldir.' };
  }
  if (room.bankerStash <= 0) {
    return { ok: false, error: 'Gizli kasada aktarılacak para yok.' };
  }
  const transfer = Math.min(room.bankerStash, Math.max(10, Math.round(amount)));
  room.bankerStash -= transfer;
  player.cash += transfer;
  checkRescueNeeded(room);
  return { ok: true, sound: 'banker' };
}

export function bankerCookBooks(
  room: InternalRoomState,
  playerId: string
): ActionResult {
  if (room.status !== 'playing') return { ok: false, error: 'Oyun aktif değil.' };
  const player = room.players.find((p) => p.id === playerId && !p.bankrupt);
  if (!player || player.role !== 'banker') {
    return { ok: false, error: 'Bu işlem sadece Bankacıya özeldir.' };
  }
  if (room.bankerCookedThisTurn) {
    return { ok: false, error: 'Bu turda zaten kayıtları makyajladın.' };
  }
  if (getSpendingPower(room, player) < 60) {
    return { ok: false, error: 'Kayıtları makyajlamak için 60M gerekli.' };
  }

  spendFromPlayer(room, player, 60);
  room.bankerSuspicion = Math.max(0, room.bankerSuspicion - 20);
  room.bankerCookedThisTurn = true;

  // Shortens the audit trail: ages the oldest active trace by 1 turn!
  const activeLogs = room.embezzleLogs.filter(
    (e) => e.bankerId === player.id && room.turnNumber - e.turn <= 3
  );
  if (activeLogs.length > 0) {
    activeLogs[0].turn -= 1;
  }

  return { ok: true, sound: 'banker' };
}

export function bankerRefundVault(
  room: InternalRoomState,
  playerId: string
): ActionResult {
  if (room.status !== 'playing') return { ok: false, error: 'Oyun aktif değil.' };
  const player = room.players.find((p) => p.id === playerId && !p.bankrupt);
  if (!player || player.role !== 'banker') {
    return { ok: false, error: 'Bu işlem sadece Bankacıya özeldir.' };
  }
  if (room.vaultDeficit <= 0) {
    return { ok: false, error: 'Kasa zaten tam dolu, açık yok.' };
  }
  if (getSpendingPower(room, player) < 100) {
    return { ok: false, error: 'Kasaya iade yapmak için 100M gerekli.' };
  }

  const prevSalary = room.currentSalary;
  spendFromPlayer(room, player, 100);
  room.vaultDeficit = Math.max(0, room.vaultDeficit - 100);
  room.currentSalary = getSalaryForDeficit(room.vaultDeficit);
  room.bankerSuspicion = Math.max(0, room.bankerSuspicion - 15);

  if (room.currentSalary > prevSalary) {
    pushNews(
      room,
      `🏛️ Kasa rezervleri güçlendirildi! Başlangıç geçiş maaşı yeniden ${room.currentSalary}M oldu.`,
      'info'
    );
  }
  return { ok: true, sound: 'cash' };
}

export function auditBanker(
  room: InternalRoomState,
  accuserId: string
): ActionResult {
  if (room.status !== 'playing' || room.rescue) {
    return { ok: false, error: 'Şu an denetim başlatılamaz.' };
  }
  const current = getCurrentPlayer(room);
  if (current.id !== accuserId) {
    return { ok: false, error: 'Bankacıyı sadece kendi sıranda denetleyebilirsin.' };
  }
  const banker = getBanker(room);
  if (!banker) {
    return { ok: false, error: 'Aktif bir bankacı bulunamadı.' };
  }
  if (banker.id === accuserId) {
    return { ok: false, error: 'Kendi kendini denetleyemezsin!' };
  }

  // Respect active Audit Truce secret pact (Sus Payı)
  const activeTruce = room.secretPacts.find(
    (p) =>
      p.type === 'audit_truce' &&
      p.status === 'active' &&
      p.fromPlayerId === banker.id &&
      p.toPlayerId === accuserId &&
      room.turnNumber <= p.expiresTurn
  );
  if (activeTruce) {
    return {
      ok: false,
      error: `Bankacı ile Tur ${activeTruce.expiresTurn}'e kadar gizli sus payı ateşkesin var!`,
    };
  }

  current.stats.auditsAttempted += 1;

  const recentLogs = room.embezzleLogs.filter(
    (e) => e.bankerId === banker.id && room.turnNumber - e.turn <= 3
  );

  if (recentLogs.length > 0) {
    const stolenAmount = recentLogs.reduce((sum, e) => sum + e.amount, 0);
    const penalty = stolenAmount * 2;
    // Seize from secret offshore stash first, then from visible cash!
    const seizedFromStash = Math.min(room.bankerStash, penalty);
    room.bankerStash -= seizedFromStash;
    banker.cash -= penalty - seizedFromStash;
    // Any remaining leftover stash of the deposed banker is confiscated into the vault!
    if (room.bankerStash > 0) {
      room.vaultDeficit = Math.max(0, room.vaultDeficit - room.bankerStash);
      room.bankerStash = 0;
    }

    const others = room.players.filter((p) => !p.bankrupt && p.id !== banker.id);
    if (others.length > 0) {
      const share = Math.floor(penalty / others.length);
      const remainder = penalty - share * others.length;
      for (const other of others) {
        other.cash += share + (other.id === current.id ? remainder : 0);
      }
    }

    // Transfer Banker role to accuser; old banker takes accuser's previous role
    const accuserOldRole = current.role || 'contractor';
    current.role = 'banker';
    banker.role = accuserOldRole;
    current.stats.auditsSucceeded += 1;

    room.embezzleLogs = [];
    room.bankerSuspicion = 0;
    room.bankerEmbezzledThisTurn = false;

    const result: AuditResult = {
      accuserId: current.id,
      accuserName: current.name,
      bankerId: banker.id,
      bankerName: banker.name,
      caught: true,
      stolenAmount,
      penaltyPaid: penalty,
      usedFreeAudit: false,
      message: `BASKIN BAŞARILI! ${banker.name} son 3 turda ${stolenAmount}M sızdırmış! ${penalty}M ceza kesilip diğer oyunculara dağıtıldı. Yeni Bankacı: ${current.name}!`,
    };
    room.lastAuditResult = result;
    pushNews(room, `🚨 ${result.message}`, 'audit');
    checkRescueNeeded(room, `${banker.name} denetim cezasını ödeyemedi!`);
    return { ok: true, sound: 'alarm' };
  }

  // Banker is clean in last 3 turns
  if (current.role === 'inspector' && !current.freeAuditUsed) {
    current.freeAuditUsed = true;
    const result: AuditResult = {
      accuserId: current.id,
      accuserName: current.name,
      bankerId: banker.id,
      bankerName: banker.name,
      caught: false,
      stolenAmount: 0,
      penaltyPaid: 0,
      usedFreeAudit: true,
      message: `Müfettiş ${current.name} ücretsiz denetim hakkını kullandı. Bankacı ${banker.name} son 3 turda temiz çıktı — ceza uygulanmadı.`,
    };
    room.lastAuditResult = result;
    pushNews(room, `🕵️ ${result.message}`, 'audit');
    return { ok: true, sound: 'pop' };
  }

  // False accusation penalty: 300M defamation compensation + 3 turns in jail
  current.cash -= DEFAMATION_FINE;
  banker.cash += DEFAMATION_FINE;
  current.position = JAIL_TILE_ID;
  current.jailTurns = JAIL_SENTENCE_TURNS;
  current.consecutiveDoubles = 0;
  room.doubleBonusRoll = false;
  // Set post_roll BEFORE rescue check so even after recovering from rescue, jailed player cannot roll on the same turn
  room.turnPhase = 'post_roll';

  const result: AuditResult = {
    accuserId: current.id,
    accuserName: current.name,
    bankerId: banker.id,
    bankerName: banker.name,
    caught: false,
    stolenAmount: 0,
    penaltyPaid: DEFAMATION_FINE,
    usedFreeAudit: false,
    message: `ASILSIZ İHBAR! Bankacı ${banker.name} temiz çıktı. ${current.name} ${DEFAMATION_FINE}M İftira Tazminatı ödedi ve ${JAIL_SENTENCE_TURNS} tur Hapse girdi!`,
  };
  room.lastAuditResult = result;
  pushNews(room, `⚖️ ${result.message}`, 'audit');

  checkRescueNeeded(room, `${current.name} iftira tazminatını ödeyemedi!`);
  return { ok: true, sound: 'alarm' };
}

export function sendPublicChat(
  room: InternalRoomState,
  fromPlayerId: string,
  text: string
): ActionResult {
  const from = room.players.find((p) => p.id === fromPlayerId);
  const cleaned = text.trim().slice(0, 220);
  if (!from || !cleaned) return { ok: false, error: 'Boş mesaj gönderilemez.' };

  room.publicChat.push({
    id: genId('chat'),
    fromPlayerId: from.id,
    fromName: from.name,
    text: cleaned,
    timestamp: Date.now(),
  });
  if (room.publicChat.length > 80) {
    room.publicChat.shift();
  }
  return { ok: true };
}

export function sendWhisper(
  room: InternalRoomState,
  fromPlayerId: string,
  toPlayerId: string,
  text: string,
  bribeAmount = 0,
  pactType?: PactType
): ActionResult {
  if (fromPlayerId === toPlayerId) {
    return { ok: false, error: 'Kendine fısıldayamazsın.' };
  }
  const from = room.players.find((p) => p.id === fromPlayerId && !p.bankrupt);
  const to = room.players.find((p) => p.id === toPlayerId && !p.bankrupt);
  if (!from || !to) return { ok: false, error: 'Oyuncu bulunamadı.' };

  const cleaned = text.trim().slice(0, 220);
  const bribe = Math.max(0, Math.round(bribeAmount || 0));
  if (!cleaned && bribe === 0 && !pactType) {
    return { ok: false, error: 'Mesaj, pakt veya rüşvet tutarı gir.' };
  }
  if (pactType && bribe < 20) {
    return { ok: false, error: 'Gizli anlaşma (pakt) teklifi için en az 20M teklif etmelisin.' };
  }
  if (bribe > 0 && from.cash < bribe) {
    return { ok: false, error: `Bu teklif için yeterli nakdin yok (${bribe}M).` };
  }

  from.stats.whispersSent += 1;

  // Handle Secret Pact proposal
  if (pactType) {
    const pact: SecretPact = {
      id: genId('pact'),
      type: pactType,
      fromPlayerId: from.id,
      toPlayerId: to.id,
      bribeAmount: bribe,
      createdTurn: room.turnNumber,
      expiresTurn: room.turnNumber + 3,
      remainingUses: pactType === 'rent_waiver' ? 1 : 0,
      status: 'pending',
    };
    room.secretPacts.push(pact);

    const pactLabel =
      pactType === 'audit_truce'
        ? `🛡️ 3 Tur Denetim Ateşkesi (${bribe}M)`
        : `🏠 1 Kez Kira Muafiyeti (${bribe}M)`;

    room.privateWhispers.push({
      id: genId('whisp'),
      fromPlayerId: from.id,
      fromName: from.name,
      toPlayerId: to.id,
      toName: to.name,
      text: cleaned || `${pactLabel} teklif ediyorum.`,
      bribeAmount: bribe,
      pactType,
      timestamp: Date.now(),
    });

    // If recipient is a Bot, immediately evaluate & reply in character!
    if (to.isBot) {
      const minAcceptable = pactType === 'audit_truce' ? 35 : 25;
      if (bribe >= minAcceptable) {
        from.cash -= bribe;
        to.cash += bribe;
        pact.status = 'active';
        const botReply =
          pactType === 'audit_truce'
            ? `Anlaştık 🤫 ${bribe}M aldım — Tur ${pact.expiresTurn}'e kadar seni asla denetlemeyeceğim.`
            : `Tamamdır 🤝 ${bribe}M aldım — arsalarımdan birine düşersen 1 kez kira almayacağım!`;
        room.privateWhispers.push({
          id: genId('whisp'),
          fromPlayerId: to.id,
          fromName: to.name,
          toPlayerId: from.id,
          toName: from.name,
          text: botReply,
          timestamp: Date.now() + 1,
        });
      } else {
        pact.status = 'rejected';
        room.privateWhispers.push({
          id: genId('whisp'),
          fromPlayerId: to.id,
          fromName: to.name,
          toPlayerId: from.id,
          toName: from.name,
          text: `Bu teklif biraz az kaldı... En az ${minAcceptable}M verirsen anlaşırız.`,
          timestamp: Date.now() + 1,
        });
      }
    }
  } else {
    // Plain whisper + optional immediate cash bribe
    if (bribe > 0) {
      from.cash -= bribe;
      to.cash += bribe;
    }

    room.privateWhispers.push({
      id: genId('whisp'),
      fromPlayerId: from.id,
      fromName: from.name,
      toPlayerId: to.id,
      toName: to.name,
      text: cleaned || (bribe > 0 ? `Gizlice ${bribe}M gönderdi.` : ''),
      bribeAmount: bribe > 0 ? bribe : undefined,
      timestamp: Date.now(),
    });

    // Context-aware Bot whisper reply!
    if (to.isBot) {
      const lower = cleaned.toLowerCase();
      let reply = 'Mesajını aldım, masayı yakından izliyorum...';
      if (lower.includes('bankac') || lower.includes('şüphe') || lower.includes('baskın')) {
        reply =
          room.vaultDeficit >= 100
            ? `Kasa maaşı ${room.currentSalary}M'e düştü! Bence de Bankacı bir şeyler çeviriyor 🕵️`
            : 'Kasa şimdilik normal görünüyor, asılsız baskın riskli olabilir.';
      } else if (lower.includes('ortak')) {
        reply =
          to.cash >= 200
            ? `Nakit durumum iyi (${to.cash}M), Ticaret sekmesinden ortaklık teklifi yolla bakalım! 🤝`
            : `Şu an nakdim biraz sıkışık (${to.cash}M), uygun oranlı teklif olursa bakarım.`;
      } else if (lower.includes('gizli') || lower.includes('hisse') || lower.includes('sat')) {
        reply = 'Gizli hisse devrine açığım, fiyat makulse Ticaret > Gizli Satış üzerinden gönder 🗡️';
      } else if (bribe > 0) {
        reply = `${bribe}M için teşekkürler! Bu iyiliğini masada unutmayacağım 😉`;
      } else if (lower.includes('destek') || lower.includes('nakit') || lower.includes('borç')) {
        reply =
          to.cash >= 300
            ? 'Ticaret > Senet/Borç bölümünden talep gönderirsen değerlendirebilirim.'
            : 'Şu an kendi nakdimi korumam gerekiyor, kusura bakma.';
      }

      room.privateWhispers.push({
        id: genId('whisp'),
        fromPlayerId: to.id,
        fromName: to.name,
        toPlayerId: from.id,
        toName: from.name,
        text: reply,
        timestamp: Date.now() + 1,
      });
    }
  }

  if (room.privateWhispers.length > 120) {
    room.privateWhispers.splice(0, room.privateWhispers.length - 120);
  }

  pushNews(
    room,
    `🗣️ ${from.name} ve ${to.name} gizlice fısıldaşıyor...`,
    'secret'
  );
  checkRescueNeeded(room);
  return { ok: true, sound: bribe > 0 ? 'cash' : 'pop' };
}

export function respondPact(
  room: InternalRoomState,
  playerId: string,
  pactId: string,
  accept: boolean
): ActionResult {
  const pact = room.secretPacts.find((p) => p.id === pactId);
  if (!pact || pact.status !== 'pending') {
    return { ok: false, error: 'Anlaşma teklifi artık geçerli değil.' };
  }
  if (pact.toPlayerId !== playerId) {
    return { ok: false, error: 'Bu anlaşmaya sadece muhatabı yanıt verebilir.' };
  }

  const from = room.players.find((p) => p.id === pact.fromPlayerId && !p.bankrupt);
  const to = room.players.find((p) => p.id === pact.toPlayerId && !p.bankrupt);
  if (!from || !to) {
    pact.status = 'rejected';
    return { ok: false, error: 'Oyuncu artık aktif değil.' };
  }

  if (!accept) {
    pact.status = 'rejected';
    room.privateWhispers.push({
      id: genId('whisp'),
      fromPlayerId: to.id,
      fromName: to.name,
      toPlayerId: from.id,
      toName: from.name,
      text: 'Gizli anlaşma teklifini reddettim.',
      timestamp: Date.now(),
    });
    return { ok: true, sound: 'pop' };
  }

  if (from.cash < pact.bribeAmount) {
    pact.status = 'rejected';
    return { ok: false, error: 'Teklif sahibinin bakiyesi yetersiz.' };
  }

  from.cash -= pact.bribeAmount;
  to.cash += pact.bribeAmount;
  pact.status = 'active';
  pact.expiresTurn = room.turnNumber + 3;

  room.privateWhispers.push({
    id: genId('whisp'),
    fromPlayerId: to.id,
    fromName: to.name,
    toPlayerId: from.id,
    toName: from.name,
    text:
      pact.type === 'audit_truce'
        ? `Anlaşma kabul edildi! Tur ${pact.expiresTurn}'e kadar denetim ateşkesi aktif 🛡️`
        : 'Anlaşma kabul edildi! 1 kez kira muafiyetin aktif 🏠',
    timestamp: Date.now(),
  });
  return { ok: true, sound: 'cash' };
}

export function requestLoan(
  room: InternalRoomState,
  borrowerId: string,
  lenderId: string,
  amount: number
): ActionResult {
  if (room.status !== 'playing') return { ok: false, error: 'Oyun aktif değil.' };
  if (borrowerId === lenderId) return { ok: false, error: 'Kendinden borç isteyemezsin.' };
  const borrower = room.players.find((p) => p.id === borrowerId && !p.bankrupt);
  const lender = room.players.find((p) => p.id === lenderId && !p.bankrupt);
  if (!borrower || !lender) return { ok: false, error: 'Oyuncu bulunamadı.' };

  const principal = Math.round(amount);
  if (principal < 20 || principal > 1000) {
    return { ok: false, error: 'Borç tutarı 20M ile 1000M arasında olmalıdır.' };
  }

  const repayAmount = Math.round(principal * 1.2);
  const loan: LoanRecord = {
    id: genId('loan'),
    lenderId,
    borrowerId,
    principal,
    repayAmount,
    createdTurn: room.turnNumber,
    dueTurn: room.turnNumber + 3,
    status: 'pending',
  };
  room.loans.push(loan);
  pushNews(
    room,
    `📜 ${borrower.name}, ${lender.name} oyuncusundan ${principal}M senet/borç istedi (3 tur sonra ${repayAmount}M).`,
    'trade'
  );
  return { ok: true, sound: 'pop' };
}

export function respondLoan(
  room: InternalRoomState,
  lenderId: string,
  loanId: string,
  accept: boolean
): ActionResult {
  const loan = room.loans.find((l) => l.id === loanId);
  if (!loan || loan.status !== 'pending') {
    return { ok: false, error: 'Senet talebi geçersiz.' };
  }
  if (loan.lenderId !== lenderId) {
    return { ok: false, error: 'Bu talebe sadece alacaklı yanıt verebilir.' };
  }

  const lender = room.players.find((p) => p.id === loan.lenderId && !p.bankrupt);
  const borrower = room.players.find((p) => p.id === loan.borrowerId && !p.bankrupt);
  if (!lender || !borrower) {
    loan.status = 'rejected';
    return { ok: false, error: 'Taraflar aktif değil.' };
  }

  if (!accept) {
    loan.status = 'rejected';
    pushNews(
      room,
      `❌ ${lender.name}, ${borrower.name} oyuncusunun ${loan.principal}M borç talebini reddetti.`,
      'trade'
    );
    return { ok: true, sound: 'pop' };
  }

  if (lender.cash < loan.principal) {
    return { ok: false, error: `Borç vermek için ${loan.principal}M nakit gerekli.` };
  }

  lender.cash -= loan.principal;
  borrower.cash += loan.principal;
  loan.status = 'active';
  loan.dueTurn = room.turnNumber + 3;

  pushNews(
    room,
    `📜 ${lender.name}, ${borrower.name} oyuncusuna ${loan.principal}M borç verdi (Tur ${loan.dueTurn}'de ${loan.repayAmount}M ödenecek).`,
    'trade'
  );

  checkRescueNeeded(room);
  return { ok: true, sound: 'cash' };
}

export function sellHouse(
  room: InternalRoomState,
  playerId: string,
  tileId: number
): ActionResult {
  const tile = room.tiles.find((t) => t.id === tileId);
  if (!tile || !tile.houseCost || tile.houses <= 0) {
    return { ok: false, error: 'Bu arsada satılacak ev yok.' };
  }
  const holding = tile.owners.find((o) => o.playerId === playerId);
  if (!holding) {
    return { ok: false, error: 'Bu arsada hissen yok.' };
  }

  const wasHotel = tile.houses === MAX_BUILDING_LEVEL;
  tile.houses -= 1;
  const baseUnit = wasHotel ? getHotelCost(tile) : tile.houseCost;
  const totalRefund = Math.round(baseUnit * 0.5);
  for (const h of tile.owners) {
    const owner = room.players.find((p) => p.id === h.playerId);
    if (owner) {
      owner.cash += Math.round((totalRefund * h.percentage) / 100);
    }
  }

  pushNews(
    room,
    wasHotel
      ? `🏨 ${tile.name} arsasındaki Otel satıldı (+${totalRefund}M paylaştırıldı).`
      : `🏚️ ${tile.name} arsasındaki bir ev yıkılıp satıldı (+${totalRefund}M paylaştırıldı).`,
    'trade'
  );
  checkRescueNeeded(room);
  return { ok: true, sound: 'cash' };
}

export function sellShareToBank(
  room: InternalRoomState,
  playerId: string,
  tileId: number
): ActionResult {
  const tile = room.tiles.find((t) => t.id === tileId);
  if (!tile || !tile.price) {
    return { ok: false, error: 'Geçersiz mülk.' };
  }
  const player = room.players.find((p) => p.id === playerId && !p.bankrupt);
  if (!player) return { ok: false, error: 'Oyuncu bulunamadı.' };

  const holding = tile.owners.find((o) => o.playerId === playerId);
  if (!holding) {
    return { ok: false, error: 'Bu mülkte hissen bulunmuyor.' };
  }

  const landValue = Math.round(tile.price * (holding.percentage / 100) * 0.6);
  const builtValue =
    tile.houses === MAX_BUILDING_LEVEL
      ? 4 * (tile.houseCost || 0) + getHotelCost(tile)
      : tile.houses * (tile.houseCost || 0);
  const houseValue = Math.round(builtValue * (holding.percentage / 100) * 0.4);
  const refund = Math.max(10, landValue + houseValue);

  player.cash += refund;
  const remaining = tile.owners.filter((o) => o.playerId !== playerId);

  if (remaining.length === 0) {
    tile.owners = [];
    tile.houses = 0;
  } else {
    // Re-normalize remaining co-owners to sum to 100%
    const sum = remaining.reduce((acc, o) => acc + o.percentage, 0);
    let assigned = 0;
    const updated: ShareHolding[] = remaining.map((o, idx) => {
      const pct =
        idx === remaining.length - 1
          ? 100 - assigned
          : Math.round((o.percentage / sum) * 100);
      assigned += pct;
      return { playerId: o.playerId, percentage: pct };
    });
    tile.owners = updated;
  }

  pushNews(
    room,
    `🏦 ${player.name}, ${tile.name} mülkündeki %${holding.percentage} hissesini bankaya ${refund}M karşılığında sattı.`,
    'trade'
  );
  checkRescueNeeded(room);
  return { ok: true, sound: 'cash' };
}

export function declareBankruptcy(
  room: InternalRoomState,
  playerId: string
): ActionResult {
  const player = room.players.find((p) => p.id === playerId && !p.bankrupt);
  if (!player) return { ok: false, error: 'Oyuncu bulunamadı.' };

  player.bankrupt = true;
  player.cash = 0;

  // Release all property shares
  for (const tile of room.tiles) {
    if (!tile.owners.some((o) => o.playerId === playerId)) continue;
    const remaining = tile.owners.filter((o) => o.playerId !== playerId);
    if (remaining.length === 0) {
      tile.owners = [];
      tile.houses = 0;
    } else {
      const sum = remaining.reduce((a, b) => a + b.percentage, 0);
      let acc = 0;
      tile.owners = remaining.map((o, idx) => {
        const pct =
          idx === remaining.length - 1
            ? 100 - acc
            : Math.round((o.percentage / sum) * 100);
        acc += pct;
        return { playerId: o.playerId, percentage: pct };
      });
    }
  }

  // Mark pending/active loans involving bankrupt player
  for (const loan of room.loans) {
    if (loan.status === 'pending' && (loan.borrowerId === playerId || loan.lenderId === playerId)) {
      loan.status = 'rejected';
    } else if (loan.status === 'active' && loan.borrowerId === playerId) {
      loan.status = 'defaulted';
    }
  }

  // Cancel pending trade offers
  for (const offer of room.tradeOffers) {
    if (
      offer.status === 'pending' &&
      (offer.fromPlayerId === playerId || offer.toPlayerId === playerId)
    ) {
      offer.status = 'expired';
    }
  }

  // If banker went bankrupt, reassign banker to another active player
  const activePlayers = room.players.filter((p) => !p.bankrupt);
  if (player.role === 'banker' && activePlayers.length > 0) {
    const newBanker =
      activePlayers.find((p) => !p.isBot) || activePlayers[0];
    newBanker.role = 'banker';
    room.embezzleLogs = [];
    room.bankerSuspicion = 0;
    pushNews(room, `🏦 Yeni Bankacı otomatik atandı!`, 'info');
  }

  pushNews(room, `💀 ${player.name} iflas etti ve masadan çekildi!`, 'bankrupt');

  if (room.rescue?.playerId === playerId) {
    room.rescue = null;
    room.turnPhase = room.preRescuePhase;
  }

  if (activePlayers.length <= 1) {
    finishGame(room);
    return { ok: true, sound: 'alarm' };
  }

  // If it was the bankrupt player's turn, advance turn immediately
  if (room.players[room.currentTurnIndex]?.id === playerId) {
    advanceTurnIndex(room);
  } else {
    // Check if another player is also waiting for rescue
    checkRescueNeeded(room);
  }

  return { ok: true, sound: 'alarm' };
}

export function skipDisconnectedTurn(
  room: InternalRoomState,
  requesterId: string
): ActionResult {
  if (room.status !== 'playing') return { ok: false, error: 'Oyun aktif değil.' };
  const requester = room.players.find((p) => p.id === requesterId);
  if (!requester?.isHost) {
    return { ok: false, error: 'Sadece oda kurucusu sırayı atlayabilir.' };
  }
  if (room.rescue) {
    return { ok: false, error: 'Acil kurtarma sürerken sıra atlanamaz.' };
  }
  const current = getCurrentPlayer(room);
  if (!current || current.isBot || current.connected) {
    return { ok: false, error: 'Sıradaki oyuncu şu an bağlı.' };
  }
  pushNews(
    room,
    `⏭️ ${current.name} bağlantısı kopuk olduğu için sırası atlandı.`,
    'info'
  );
  room.activeCard = null;
  room.bankAuctionTileId = null;
  room.doubleBonusRoll = false;
  room.bankerEmbezzledThisTurn = false;
  room.bankerCookedThisTurn = false;
  current.consecutiveDoubles = 0;
  advanceTurnIndex(room);
  return { ok: true, sound: 'pop' };
}

export function checkRescueTimeout(
  room: InternalRoomState,
  now = Date.now()
): boolean {
  if (!room.rescue || room.status !== 'playing') return false;
  if (now >= room.rescue.deadline) {
    const targetId = room.rescue.playerId;
    const p = room.players.find((pl) => pl.id === targetId);
    if (p && p.cash < 0) {
      declareBankruptcy(room, targetId);
      return true;
    } else {
      room.rescue = null;
      room.turnPhase = room.preRescuePhase;
      return true;
    }
  }
  return false;
}

export function settleDueLoansForPlayer(
  room: InternalRoomState,
  playerId: string
): void {
  const borrower = room.players.find((p) => p.id === playerId && !p.bankrupt);
  if (!borrower) return;

  const dueLoans = room.loans.filter(
    (l) =>
      l.status === 'active' &&
      l.borrowerId === playerId &&
      room.turnNumber >= l.dueTurn
  );

  for (const loan of dueLoans) {
    const lender = room.players.find((p) => p.id === loan.lenderId);
    borrower.cash -= loan.repayAmount;
    if (lender && !lender.bankrupt) {
      lender.cash += loan.repayAmount;
    }
    loan.status = 'repaid';
    pushNews(
      room,
      `⏰ Vade doldu! ${borrower.name}, ${lender?.name || 'alacaklı'} oyuncusuna ${loan.repayAmount}M senet borcunu ödedi.`,
      'trade'
    );
  }
}

export function endTurn(room: InternalRoomState, playerId: string): ActionResult {
  if (room.status !== 'playing') return { ok: false, error: 'Oyun aktif değil.' };
  if (room.rescue) return { ok: false, error: 'Acil kurtarma bitmeden tur sonlandırılamaz.' };
  const player = getCurrentPlayer(room);
  if (player.id !== playerId) return { ok: false, error: 'Sıra sende değil.' };
  if (room.turnPhase !== 'post_roll') {
    return { ok: false, error: 'Turu bitirmek için önce zar atmalısın.' };
  }
  if (room.doubleBonusRoll) {
    return { ok: false, error: 'Çift zar attın! Turu bitirmeden önce bir kez daha zar atmalısın.' };
  }

  player.consecutiveDoubles = 0;
  room.activeCard = null;
  room.bankAuctionTileId = null;
  room.doubleBonusRoll = false;
  room.bankerEmbezzledThisTurn = false;
  room.bankerCookedThisTurn = false;

  // Expire outdated audit truces
  for (const pact of room.secretPacts) {
    if (pact.type === 'audit_truce' && pact.status === 'active' && room.turnNumber > pact.expiresTurn) {
      pact.status = 'expired';
    }
  }

  // Expire pending partnership_buy offers for the tile left behind
  for (const o of room.tradeOffers) {
    if (o.status === 'pending' && o.type === 'partnership_buy' && o.fromPlayerId === playerId) {
      o.status = 'expired';
    }
  }

  advanceTurnIndex(room);
  return { ok: true, sound: 'pop' };
}

function advanceTurnIndex(room: InternalRoomState): void {
  const activeCount = room.players.filter((p) => !p.bankrupt).length;
  if (activeCount <= 1) {
    finishGame(room);
    return;
  }

  let nextIdx = room.currentTurnIndex;
  let wrapped = false;

  for (let step = 0; step < room.players.length; step++) {
    nextIdx += 1;
    if (nextIdx >= room.players.length) {
      nextIdx = 0;
      wrapped = true;
    }
    if (!room.players[nextIdx].bankrupt) break;
  }

  if (wrapped) {
    room.turnNumber += 1;

    // Delayed round-end economic settlement so Banker steals aren't instantly exposed on click!
    const newSalary = getSalaryForDeficit(room.vaultDeficit);
    if (newSalary !== room.currentSalary) {
      const dropped = newSalary < room.currentSalary;
      room.currentSalary = newSalary;
      pushNews(
        room,
        dropped
          ? `📊 Dönemlik Kasa Raporu: Nakit dengesi zayıfladı — Başlangıç maaşı ${newSalary}M oldu.`
          : `📊 Dönemlik Kasa Raporu: Kasa dengesi toparlandı — Başlangıç maaşı ${newSalary}M oldu.`,
        dropped ? 'crisis' : 'info'
      );
    }

    if (room.pendingSkimCount > 0) {
      const banker = getBanker(room);
      const totalFee = room.pendingSkimCount * 30;
      room.pendingSkimCount = 0;
      for (const p of room.players) {
        if (!p.bankrupt && p.id !== banker?.id) {
          p.cash -= totalFee;
        }
      }
      pushNews(
        room,
        `🧾 Dönemlik banka işlem masrafı tahsil edildi (-${totalFee}M).`,
        'crisis'
      );
    }
  }

  if (room.maxTurns > 0 && room.turnNumber > room.maxTurns) {
    finishGame(room);
    return;
  }

  room.currentTurnIndex = nextIdx;
  room.turnPhase = 'waiting_roll';

  const nextPlayer = room.players[nextIdx];
  settleDueLoansForPlayer(room, nextPlayer.id);
  checkRescueNeeded(room, `${nextPlayer.name} vadesi gelen borcunu ödeyemedi!`);
}

export function calculatePlayerNetWorth(
  room: InternalRoomState,
  player: PlayerState
): number {
  if (player.bankrupt) return 0;
  let worth = player.cash + (player.role === 'banker' ? room.bankerStash : 0);
  for (const tile of room.tiles) {
    const h = tile.owners.find((o) => o.playerId === player.id);
    if (h && tile.price) {
      worth += Math.round((tile.price * h.percentage) / 100);
      const builtValue =
        tile.houses === MAX_BUILDING_LEVEL
          ? 4 * (tile.houseCost || 0) + getHotelCost(tile)
          : tile.houses * (tile.houseCost || 0);
      worth += Math.round((builtValue * h.percentage) / 100);
    }
  }
  return worth;
}

export function finishGame(room: InternalRoomState): void {
  room.status = 'finished';
  room.turnPhase = 'game_over';
  room.rescue = null;

  const ranked = [...room.players]
    .map((p) => ({ player: p, netWorth: calculatePlayerNetWorth(room, p) }))
    .sort((a, b) => {
      if (a.player.bankrupt !== b.player.bankrupt) {
        return a.player.bankrupt ? 1 : -1;
      }
      return b.netWorth - a.netWorth;
    });

  // Determine unique fun awards
  const maxEmbezzle = Math.max(0, ...room.players.map((p) => p.stats.totalEmbezzled));
  const maxBetray = Math.max(0, ...room.players.map((p) => p.stats.secretSalesCount));
  const maxHouses = Math.max(0, ...room.players.map((p) => p.stats.housesBuilt));
  const maxAudit = Math.max(0, ...room.players.map((p) => p.stats.auditsSucceeded));
  const maxWhispers = Math.max(0, ...room.players.map((p) => p.stats.whispersSent));

  const assignedAwards = new Set<string>();

  room.endGameAwards = ranked.map((entry, idx) => {
    const p = entry.player;
    let title = 'Masum Vatandaş';
    let description = 'Kirli işlere bulaşmadan masayı tamamladı.';

    if (
      maxEmbezzle > 0 &&
      p.stats.totalEmbezzled === maxEmbezzle &&
      !assignedAwards.has('mouse')
    ) {
      assignedAwards.add('mouse');
      title = 'Yılın Banka Faresi 🐀';
      description = `Kasadan toplam ${p.stats.totalEmbezzled}M sızdırdı!`;
    } else if (
      maxBetray > 0 &&
      p.stats.secretSalesCount === maxBetray &&
      !assignedAwards.has('betray')
    ) {
      assignedAwards.add('betray');
      title = 'Sırtından Bıçaklayan 🗡️';
      description = `${p.stats.secretSalesCount} kez ortağının haberi olmadan hisse sattı!`;
    } else if (
      maxHouses > 0 &&
      p.stats.housesBuilt === maxHouses &&
      !assignedAwards.has('concrete')
    ) {
      assignedAwards.add('concrete');
      title = 'Beton Kralı 🏗️';
      description = `İstanbul semtlerine toplam ${p.stats.housesBuilt} ev dikti!`;
    } else if (
      maxAudit > 0 &&
      p.stats.auditsSucceeded === maxAudit &&
      !assignedAwards.has('inspector')
    ) {
      assignedAwards.add('inspector');
      title = 'Demir Yumruk Müfettiş 🕵️';
      description = `Kirli bankacıyı suçüstü yakaladı!`;
    } else if (
      maxWhispers > 0 &&
      p.stats.whispersSent === maxWhispers &&
      !assignedAwards.has('whisper')
    ) {
      assignedAwards.add('whisper');
      title = 'Kulislerin Efendisi 🗣️';
      description = `${p.stats.whispersSent} kez masada gizli fısıldaşma yürüttü.`;
    } else if (p.bankrupt) {
      title = 'İflas Bayrağı 🏳️';
      description = 'Sert piyasa koşullarına dayanamadı.';
    } else if (idx === 0) {
      title = 'Masum Vatandaş & Masa Lideri 👑';
      description = 'Tertemiz stratejiyle masanın en zengini oldu!';
    }

    return {
      playerId: p.id,
      playerName: p.name,
      avatar: p.avatar,
      title,
      description,
      netWorth: entry.netWorth,
      rank: idx + 1,
    };
  });

  const winner = ranked[0];
  pushNews(
    room,
    `🏆 Oyun bitti! Kazanan: ${winner.player.name} (${winner.netWorth}M toplam varlık).`,
    'info'
  );
}

/**
 * Executes a single safe autonomous bot step so bots never block the game.
 * Returns true if any state changed.
 */
export function runBotStep(room: InternalRoomState): boolean {
  if (room.status !== 'playing') return false;

  // 1. Always let Bots respond promptly to pending trade offers or loan requests (including during Human Emergency Rescue!)
  const pendingBotOffer = room.tradeOffers.find((o) => {
    if (o.status !== 'pending') return false;
    const target = room.players.find((p) => p.id === o.toPlayerId);
    return target?.isBot && !target.bankrupt;
  });
  if (pendingBotOffer) {
    const bot = room.players.find((p) => p.id === pendingBotOffer.toPlayerId)!;
    const tile = room.tiles.find((t) => t.id === pendingBotOffer.tileId);
    const builtValue =
      tile && tile.houseCost
        ? tile.houses === MAX_BUILDING_LEVEL
          ? 4 * tile.houseCost + getHotelCost(tile)
          : tile.houses * tile.houseCost
        : 0;
    const fairValue = tile?.price
      ? Math.round(((tile.price + builtValue) * pendingBotOffer.offeredShare) / 100)
      : 100;

    let shouldAccept = false;
    if (pendingBotOffer.type === 'full_sale') {
      const botOwnsSameColor =
        tile?.colorGroup !== undefined &&
        room.tiles.some(
          (t) =>
            t.id !== tile.id &&
            t.colorGroup === tile.colorGroup &&
            t.owners.some((o) => o.playerId === bot.id)
        );
      const maxWilling = Math.round(fairValue * (botOwnsSameColor ? 1.45 : 1.15));
      shouldAccept =
        bot.cash >= pendingBotOffer.price + 150 && pendingBotOffer.price <= maxWilling;
    } else if (pendingBotOffer.type === 'buy_request') {
      const hasMonopolyOrHouses =
        tile &&
        (tile.houses > 0 || canBuildHouseOnTile(tile, room.tiles, bot.id).allowed);
      const minAccept = hasMonopolyOrHouses
        ? Math.round(fairValue * 1.85)
        : bot.cash < 250
        ? Math.round(fairValue * 1.05)
        : Math.round(fairValue * 1.35);
      shouldAccept = pendingBotOffer.price >= minAccept;
    } else {
      shouldAccept =
        bot.cash >= pendingBotOffer.price + 100 &&
        pendingBotOffer.price <= Math.round(fairValue * 1.25);
    }

    const res = respondTradeOffer(room, bot.id, pendingBotOffer.id, shouldAccept);
    if (!res.ok) {
      pendingBotOffer.status = 'rejected';
    }
    return true;
  }

  const pendingBotLoan = room.loans.find((l) => {
    if (l.status !== 'pending') return false;
    const lender = room.players.find((p) => p.id === l.lenderId);
    return lender?.isBot && !lender.bankrupt;
  });
  if (pendingBotLoan) {
    const bot = room.players.find((p) => p.id === pendingBotLoan.lenderId)!;
    const canLend = bot.cash >= pendingBotLoan.principal + 220;
    const res = respondLoan(room, bot.id, pendingBotLoan.id, canLend);
    if (!res.ok) {
      pendingBotLoan.status = 'rejected';
    }
    return true;
  }

  // 2. Handle bot in emergency rescue
  if (room.rescue) {
    const rescuePlayer = room.players.find((p) => p.id === room.rescue!.playerId);
    if (rescuePlayer?.isBot) {
      const houseTile = room.tiles.find(
        (t) => t.houses > 0 && t.owners.some((o) => o.playerId === rescuePlayer.id)
      );
      if (houseTile && sellHouse(room, rescuePlayer.id, houseTile.id).ok) {
        return true;
      }
      const shareTile = room.tiles.find((t) =>
        t.owners.some((o) => o.playerId === rescuePlayer.id)
      );
      if (shareTile && sellShareToBank(room, rescuePlayer.id, shareTile.id).ok) {
        return true;
      }
      declareBankruptcy(room, rescuePlayer.id);
      return true;
    }
    return false;
  }

  // 3. Current turn bot logic
  const current = getCurrentPlayer(room);
  if (!current || !current.isBot || current.bankrupt) return false;

  if (room.turnPhase === 'waiting_roll') {
    const banker = getBanker(room);
    if (banker && banker.id !== current.id && room.vaultDeficit >= 120) {
      const hasTruce = room.secretPacts.some(
        (p) =>
          p.type === 'audit_truce' &&
          p.status === 'active' &&
          p.fromPlayerId === banker.id &&
          p.toPlayerId === current.id &&
          room.turnNumber <= p.expiresTurn
      );
      const raidChance = room.vaultDeficit >= 200 ? 0.35 : 0.18;
      if (!hasTruce && Math.random() < raidChance) {
        if (auditBanker(room, current.id).ok) {
          return true;
        }
      }
    }

    if (current.jailTurns > 0 && current.cash >= 500) {
      if (payBail(room, current.id).ok) {
        return true;
      }
    }
    return rollDice(room, current.id).ok;
  }

  if (room.turnPhase === 'post_roll') {
    const tile = room.tiles[current.position];
    if (
      tile &&
      (tile.type === 'district' || tile.type === 'transit') &&
      tile.owners.length === 0 &&
      tile.price &&
      current.cash >= tile.price + 60
    ) {
      if (buyTile(room, current.id, tile.id, false).ok) {
        return true;
      }
    }

    if (room.bankAuctionTileId !== null) {
      const aucTile = room.tiles[room.bankAuctionTileId];
      if (
        aucTile &&
        aucTile.owners.length === 0 &&
        aucTile.price &&
        current.cash >= Math.round(aucTile.price * 0.8) + 80
      ) {
        if (buyTile(room, current.id, aucTile.id, true).ok) {
          return true;
        }
      }
    }

    // Try building on any eligible district; if co-owner lacks cash, skip cleanly to endTurn!
    const buildables = room.tiles.filter(
      (t) =>
        t.type === 'district' &&
        t.houses < MAX_BUILDING_LEVEL &&
        t.houseCost &&
        t.owners.some((o) => o.playerId === current.id) &&
        canBuildHouseOnTile(t, room.tiles, current.id).allowed &&
        current.cash >= getNextBuildCost(t) + 220
    );
    for (const candidate of buildables) {
      if (buildHouse(room, current.id, candidate.id).ok) {
        return true;
      }
    }

    // If bot rolled a double, take its bonus roll before ending turn!
    if (room.doubleBonusRoll) {
      return rollDice(room, current.id).ok;
    }

    return endTurn(room, current.id).ok;
  }

  return false;
}

/**
 * Builds a sanitized state snapshot tailored specifically for `viewerPlayerId`
 * (hides Banker secret drawer from non-bankers, hides private whispers & secret sale offers from third parties).
 */
export function getPublicStateForPlayer(
  room: InternalRoomState,
  viewerPlayerId: string
): RoomPublicState {
  const viewer = room.players.find((p) => p.id === viewerPlayerId);
  const isBanker = viewer?.role === 'banker' && !viewer.bankrupt;

  const visibleWhispers = room.privateWhispers.filter(
    (m) => m.fromPlayerId === viewerPlayerId || m.toPlayerId === viewerPlayerId
  );

  const visibleOffers = room.tradeOffers.filter((o) => {
    if (o.status !== 'pending') return false;
    if (o.type === 'secret_sale') {
      return o.fromPlayerId === viewerPlayerId || o.toPlayerId === viewerPlayerId;
    }
    return true;
  });

  const visiblePacts = room.secretPacts.filter(
    (p) =>
      (p.status === 'pending' || p.status === 'active') &&
      (p.fromPlayerId === viewerPlayerId || p.toPlayerId === viewerPlayerId)
  );

  const recentBankerLogs = isBanker
    ? room.embezzleLogs.filter(
        (e) => e.bankerId === viewerPlayerId && room.turnNumber - e.turn <= 3
      )
    : [];
  const currentPenaltyPreview =
    recentBankerLogs.reduce((sum, e) => sum + e.amount, 0) * 2;

  return {
    roomCode: room.roomCode,
    status: room.status,
    maxTurns: room.maxTurns,
    turnNumber: room.turnNumber,
    currentTurnIndex: room.currentTurnIndex,
    turnPhase: room.turnPhase,
    lastDice: room.lastDice,
    lastMoveSteps: room.lastMoveSteps,
    doubleBonusRoll: room.doubleBonusRoll,
    vaultDeficit: room.vaultDeficit,
    currentSalary: room.currentSalary,
    players: room.players,
    tiles: room.tiles,
    news: room.news,
    publicChat: room.publicChat,
    privateWhispers: visibleWhispers,
    secretPacts: visiblePacts,
    tradeOffers: visibleOffers,
    loans: room.loans.filter((l) => l.status === 'pending' || l.status === 'active'),
    activeCard: room.activeCard,
    lastAuditResult: room.lastAuditResult,
    rescue: room.rescue,
    bankAuctionTileId: room.bankAuctionTileId,
    bankerSecret: isBanker
      ? {
          suspicion: room.bankerSuspicion,
          stash: room.bankerStash,
          lastEmbezzleTurn:
            room.embezzleLogs.length > 0
              ? room.embezzleLogs[room.embezzleLogs.length - 1].turn
              : 0,
          recentLogs: recentBankerLogs,
          embezzledThisTurn: room.bankerEmbezzledThisTurn,
          cookedThisTurn: room.bankerCookedThisTurn,
          currentPenaltyPreview,
        }
      : null,
    endGameAwards: room.endGameAwards,
    myPlayerId: viewerPlayerId,
  };
}
