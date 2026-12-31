export type RoleType = 'banker' | 'contractor' | 'realtor' | 'inspector';

export type TileType =
  | 'start'
  | 'district'
  | 'transit'
  | 'opportunity'
  | 'crisis'
  | 'jail'
  | 'bank_auction'
  | 'tax';

export interface ShareHolding {
  playerId: string;
  percentage: number; // 1..100, sum across owners === 100
}

export interface TileState {
  id: number;
  name: string;
  shortName?: string;
  defaultName: string;
  type: TileType;
  colorGroup?: number;
  colorHex?: string;
  price?: number;
  baseRent?: number;
  houseCost?: number;
  houses: number; // 0..4
  owners: ShareHolding[]; // empty if bank-owned
}

export interface PlayerStats {
  totalEmbezzled: number;
  secretSalesCount: number;
  housesBuilt: number;
  auditsSucceeded: number;
  auditsAttempted: number;
  whispersSent: number;
  rentCollected: number;
  rentPaid: number;
  partnershipsFormed: number;
}

export interface PlayerState {
  id: string;
  sessionId: string;
  name: string;
  avatar: string;
  color: string;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  cash: number;
  position: number; // 0..39
  role: RoleType | null;
  jailTurns: number; // 0 = free, 1..3 = remaining turns in jail
  consecutiveDoubles: number; // 0..2; 3rd consecutive double sends straight to Jail
  bankrupt: boolean;
  freeAuditUsed: boolean; // For inspector role
  stats: PlayerStats;
}

export interface EmbezzleRecord {
  id: string;
  turn: number;
  amount: number;
  bankerId: string;
  kind: 'small' | 'large' | 'skim';
}

export type PactType = 'audit_truce' | 'rent_waiver';

export interface SecretPact {
  id: string;
  type: PactType;
  fromPlayerId: string; // who paid / requested the protection
  toPlayerId: string; // who granted the protection (e.g. won't audit / won't charge rent)
  bribeAmount: number;
  createdTurn: number;
  expiresTurn: number; // for audit_truce: createdTurn + 3
  remainingUses: number; // for rent_waiver: 1
  status: 'pending' | 'active' | 'used' | 'expired' | 'rejected';
}

export interface TradeOffer {
  id: string;
  type: 'partnership_buy' | 'partnership_existing' | 'secret_sale';
  fromPlayerId: string;
  toPlayerId: string;
  tileId: number;
  offeredShare: number; // percentage for the target (for partnership_buy/existing) or share sold (for secret_sale)
  price: number; // amount target pays (for existing/secret_sale) or target's share cost (for partnership_buy)
  createdAt: number;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
}

export interface LoanRecord {
  id: string;
  lenderId: string;
  borrowerId: string;
  principal: number;
  repayAmount: number; // principal * 1.2
  createdTurn: number;
  dueTurn: number; // createdTurn + 3
  status: 'pending' | 'active' | 'repaid' | 'defaulted' | 'rejected';
}

export interface NewsItem {
  id: string;
  turn: number;
  text: string;
  category: 'info' | 'trade' | 'secret' | 'audit' | 'card' | 'crisis' | 'bankrupt';
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  fromPlayerId: string;
  fromName: string;
  toPlayerId?: string; // undefined = public chat, set = private whisper
  toName?: string;
  text: string;
  bribeAmount?: number;
  pactType?: PactType;
  timestamp: number;
}

export interface CardDefinition {
  id: string;
  deck: 'opportunity' | 'crisis';
  title: string;
  description: string;
  effectType:
    | 'gain_cash'
    | 'lose_cash'
    | 'pay_per_house'
    | 'gain_per_property'
    | 'go_to_start'
    | 'go_to_jail'
    | 'move_steps'
    | 'collect_from_all'
    | 'pay_to_all'
    | 'free_house'
    | 'audit_hint'
    | 'vault_relief';
  amount?: number;
}

export interface ActiveCardModal {
  card: CardDefinition;
  playerId: string;
  playerName: string;
  effectSummary: string;
}

export interface AuditResult {
  accuserId: string;
  accuserName: string;
  bankerId: string;
  bankerName: string;
  caught: boolean;
  stolenAmount: number;
  penaltyPaid: number;
  usedFreeAudit: boolean;
  message: string;
}

export interface RescueState {
  playerId: string;
  deadline: number; // epoch ms
  reason: string;
}

export type TurnPhase =
  | 'waiting_roll'
  | 'post_roll'
  | 'rescue'
  | 'game_over';

export interface EndGameAward {
  playerId: string;
  playerName: string;
  avatar: string;
  title: string;
  description: string;
  netWorth: number;
  rank: number;
}

export interface BankerSecretState {
  suspicion: number; // 0..100
  stash: number; // Secret offshore cash only Banker sees (prevents public cash-jump giveaway!)
  lastEmbezzleTurn: number;
  recentLogs: EmbezzleRecord[];
  embezzledThisTurn: boolean;
  cookedThisTurn: boolean;
  currentPenaltyPreview: number;
}

export interface RoomPublicState {
  roomCode: string;
  status: 'lobby' | 'playing' | 'finished';
  maxTurns: number;
  turnNumber: number;
  currentTurnIndex: number;
  turnPhase: TurnPhase;
  lastDice: number[] | null;
  lastMoveSteps: number;
  doubleBonusRoll: boolean;
  vaultDeficit: number;
  currentSalary: number;
  players: PlayerState[];
  tiles: TileState[];
  news: NewsItem[];
  publicChat: ChatMessage[];
  privateWhispers: ChatMessage[]; // filtered per recipient on server before emitting
  secretPacts: SecretPact[]; // filtered so only participants see their own pacts
  tradeOffers: TradeOffer[]; // filtered so secret_sale only visible to sender & receiver
  loans: LoanRecord[];
  activeCard: ActiveCardModal | null;
  lastAuditResult: AuditResult | null;
  rescue: RescueState | null;
  bankAuctionTileId: number | null; // optional discounted property when landing on tile 12
  bankerSecret: BankerSecretState | null; // ONLY sent to the current Banker
  endGameAwards: EndGameAward[];
  myPlayerId: string;
}

export type ReactionType = 'clap' | 'tomato' | 'money' | 'spy';

export interface FloatingReactionEvent {
  id: string;
  playerId: string;
  playerName: string;
  reaction: ReactionType;
  timestamp: number;
}

export const ROLE_INFO: Record<
  RoleType,
  { name: string; badge: string; shortDesc: string; detail: string }
> = {
  banker: {
    name: 'Bankacı',
    badge: '🏦',
    shortDesc: 'Gizli kasa paneli erişimi',
    detail:
      'Gizli Bankacı Paneli ile kasadan gizlice para sızdırabilirsin. Ancak son 3 tur içinde iz bırakırsan denetimde yakalanırsın!',
  },
  contractor: {
    name: 'Müteahhit',
    badge: '🏗️',
    shortDesc: 'Ev dikme %15 indirimli',
    detail:
      'Kendi arsalarına veya ortak arsalarına ev dikerken kendi payına düşen maliyet %15 indirimlidir.',
  },
  realtor: {
    name: 'Emlakçı',
    badge: '🤝',
    shortDesc: 'Ticaretlerden %5 komisyon',
    detail:
      'Masada oyuncular arasında gerçekleşen tüm hisse ve ortaklık ticaretlerinden otomatik %5 komisyon kazanırsın.',
  },
  inspector: {
    name: 'Müfettiş',
    badge: '🕵️',
    shortDesc: '1 kez cezasız denetim hakkı',
    detail:
      'Bankacıyı ilk kez denetlediğinde temiz çıksa bile 300M iftira cezası ödemez ve 3 tur hapse girmezsin.',
  },
};

export const AVATARS = ['🦊', '🦉', '🦁', '🐼', '🐺', '🦅', '🐯', '🐙', '🐸', '🦝'];

export const PLAYER_COLORS = [
  '#5F8575',
  '#D4A359',
  '#D96B6B',
  '#6A8CAF',
  '#9C7CA5',
  '#4A6B6E',
];
