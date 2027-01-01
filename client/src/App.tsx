import React, { useEffect, useRef, useState } from 'react';
import {
  Map as MapIcon,
  Handshake,
  Building2,
  MessageCircle,
  Menu,
  Volume2,
  VolumeX,
  Dices,
  CheckCircle2,
  ShieldAlert,
  Lock,
  Landmark,
  Unlock,
} from 'lucide-react';
import {
  FloatingReactionEvent,
  ReactionType,
  ROLE_INFO,
  RoomPublicState,
  TileState,
} from '@shared/types';
import { BOARD_SIZE } from '@shared/board';
import {
  getBackendUrl,
  getOrCreateSessionId,
  getRoomCodeFromUrl,
  getSavedProfile,
  getSavedRoomCode,
  getSocket,
  saveProfile,
  saveRoomCode,
} from './utils/socket';
import { soundEngine, SoundKind } from './utils/sound';
import { Lobby } from './components/Lobby';
import { BoardGrid } from './components/BoardGrid';
import { TileModal } from './components/TileModal';
import { BankerDrawer } from './components/BankerDrawer';
import { TradeTab } from './components/TradeTab';
import { PropertiesTab } from './components/PropertiesTab';
import { ChatTab } from './components/ChatTab';
import { MenuTab } from './components/MenuTab';
import { RescueModal } from './components/RescueModal';
import { CardModal } from './components/CardModal';
import { AuditResultModal } from './components/AuditResultModal';
import { GameOverScreen } from './components/GameOverScreen';
import { FloatingReactions } from './components/FloatingReactions';
import { NewsArchiveModal } from './components/NewsArchiveModal';

type NavTab = 'map' | 'trade' | 'properties' | 'chat' | 'menu';
type SideTab = Exclude<NavTab, 'map'>;
type DesktopRightTab = 'chat' | 'trade' | 'menu';

export default function App() {
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('map');
  const [desktopRightTab, setDesktopRightTab] = useState<DesktopRightTab>('chat');
  const [tradeInitSection, setTradeInitSection] = useState<'offers' | 'partner' | 'secret' | 'loan'>('offers');
  const [chatInitMode, setChatInitMode] = useState<'public' | 'whisper'>('public');
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [bankerDrawerOpen, setBankerDrawerOpen] = useState(false);
  const [newsArchiveOpen, setNewsArchiveOpen] = useState(false);
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [toast, setToast] = useState<{ text: string; type: 'info' | 'error' } | null>(null);
  const [lanIps, setLanIps] = useState<string[]>([]);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [diceAnimating, setDiceAnimating] = useState(false);
  const [dismissedCardKey, setDismissedCardKey] = useState<string>('');
  const [dismissedAuditKey, setDismissedAuditKey] = useState<string>('');
  const [reactions, setReactions] = useState<
    (FloatingReactionEvent & { leftPct: number })[]
  >([]);

  // Step-by-step pawn animation positions
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const animTimersRef = useRef<number[]>([]);

  const savedProfile = getSavedProfile();
  const sessionIdRef = useRef<string>(getOrCreateSessionId());

  const showToast = (text: string, type: 'info' | 'error' = 'info') => {
    setToast({ text, type });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  // Fetch LAN IPs and active public tunnel URL (auto-refreshes every 15s so Lobby never shows a stale tunnel link)
  useEffect(() => {
    let active = true;
    const loadInfo = () => {
      fetch(`${getBackendUrl()}/api/lan-info`)
        .then((r) => r.json())
        .then((data) => {
          if (!active) return;
          if (Array.isArray(data?.ips)) setLanIps(data.ips);
          if (typeof data?.publicUrl === 'string' && data.publicUrl.startsWith('https://')) {
            setPublicUrl(data.publicUrl);
          }
        })
        .catch(() => {});
    };
    loadInfo();
    const timer = window.setInterval(loadInfo, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Socket connection + automatic session reconnect + mobile screen wake sync
  useEffect(() => {
    const socket = getSocket();

    const attemptReconnect = () => {
      const savedCode = getSavedRoomCode();
      const urlCode = getRoomCodeFromUrl();
      // If user opened an explicit invite link for a DIFFERENT room, don't force them back into an old room
      if (urlCode && savedCode && urlCode !== savedCode) {
        saveRoomCode(null);
        return;
      }
      if (savedCode) {
        socket.emit(
          'reconnect_session',
          { roomCode: savedCode, sessionId: sessionIdRef.current },
          (res: { ok: boolean; notFound?: boolean } | undefined) => {
            // ONLY reset room state if server explicitly confirmed room/seat no longer exists!
            if (res && res.notFound) {
              saveRoomCode(null);
              setRoom(null);
            }
          }
        );
      }
    };

    const handleConnect = () => {
      setConnected(true);
      attemptReconnect();
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (!socket.connected) {
          socket.connect();
        } else {
          attemptReconnect();
          socket.emit('sync_state');
        }
      }
    };

    const handleRoomState = (nextState: RoomPublicState) => {
      if (nextState?.roomCode) {
        saveRoomCode(nextState.roomCode);
      }
      const normalized: RoomPublicState = {
        ...nextState,
        secretPacts: Array.isArray(nextState.secretPacts) ? nextState.secretPacts : [],
        tradeOffers: Array.isArray(nextState.tradeOffers) ? nextState.tradeOffers : [],
        loans: Array.isArray(nextState.loans) ? nextState.loans : [],
        news: Array.isArray(nextState.news) ? nextState.news : [],
        publicChat: Array.isArray(nextState.publicChat) ? nextState.publicChat : [],
        privateWhispers: Array.isArray(nextState.privateWhispers) ? nextState.privateWhispers : [],
      };
      setRoom((prev) => {
        // Trigger dice animation when dice roll changes
        if (
          normalized.lastDice &&
          normalized.lastDice.length > 0 &&
          (!prev?.lastDice ||
            prev.lastDice.join(',') !== normalized.lastDice.join(',') ||
            prev.currentTurnIndex !== normalized.currentTurnIndex ||
            prev.turnNumber !== normalized.turnNumber)
        ) {
          setDiceAnimating(true);
          setTimeout(() => setDiceAnimating(false), 620);
        }
        return normalized;
      });
    };

    const handlePlaySound = (kind: SoundKind) => {
      soundEngine.play(kind);
    };

    const handleReaction = (ev: FloatingReactionEvent) => {
      soundEngine.play('pop');
      const leftPct = 18 + Math.floor(Math.random() * 64);
      setReactions((prev) => [...prev, { ...ev, leftPct }]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== ev.id));
      }, 2300);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('room_state', handleRoomState);
    socket.on('play_sound', handlePlaySound);
    socket.on('floating_reaction', handleReaction);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (socket.connected) {
      handleConnect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('room_state', handleRoomState);
      socket.off('play_sound', handlePlaySound);
      socket.off('floating_reaction', handleReaction);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Animate pawn movement step-by-step around the 32-tile loop at a calm, readable pace
  useEffect(() => {
    if (!room) return;
    animTimersRef.current.forEach((id) => window.clearTimeout(id));
    animTimersRef.current = [];

    setDisplayPositions((prev) => {
      const next = { ...prev };
      for (const p of room.players) {
        const prevPos = prev[p.id];
        if (prevPos === undefined) {
          next[p.id] = p.position;
        } else if (prevPos !== p.position) {
          const forwardDist = (p.position - prevPos + BOARD_SIZE) % BOARD_SIZE;
          if (forwardDist > 0 && forwardDist <= 12) {
            for (let step = 1; step <= forwardDist; step++) {
              const stepPos = (prevPos + step) % BOARD_SIZE;
              const timerId = window.setTimeout(() => {
                setDisplayPositions((cur) => ({ ...cur, [p.id]: stepPos }));
              }, step * 240);
              animTimersRef.current.push(timerId);
            }
          } else {
            next[p.id] = p.position;
          }
        }
      }
      return next;
    });
  }, [room?.players.map((p) => `${p.id}:${p.position}`).join('|')]);

  const emitAction = (
    event: string,
    payload?: unknown,
    successMsg?: string
  ) => {
    const socket = getSocket();
    const cb = (res: { ok: boolean; error?: string }) => {
      if (!res?.ok && res?.error) {
        showToast(res.error, 'error');
      } else if (successMsg) {
        showToast(successMsg, 'info');
      }
    };
    if (payload !== undefined) {
      socket.emit(event, payload, cb);
    } else {
      socket.emit(event, cb);
    }
  };

  const handleCreateRoom = (name: string, avatar: string, customCode: string) => {
    saveProfile(name, avatar);
    getSocket().emit(
      'create_room',
      {
        sessionId: sessionIdRef.current,
        name,
        avatar,
        roomCode: customCode || undefined,
      },
      (res: { ok: boolean; roomCode?: string; error?: string }) => {
        if (res?.ok && res.roomCode) {
          saveRoomCode(res.roomCode);
          soundEngine.play('pop');
        } else if (res?.error) {
          showToast(res.error, 'error');
        }
      }
    );
  };

  const handleJoinRoom = (roomCode: string, name: string, avatar: string) => {
    saveProfile(name, avatar);
    getSocket().emit(
      'join_room',
      {
        roomCode,
        sessionId: sessionIdRef.current,
        name,
        avatar,
      },
      (res: { ok: boolean; roomCode?: string; error?: string }) => {
        if (res?.ok && res.roomCode) {
          saveRoomCode(res.roomCode);
          soundEngine.play('pop');
        } else if (res?.error) {
          showToast(res.error, 'error');
        }
      }
    );
  };

  const handleLeaveRoom = () => {
    getSocket().emit('leave_room');
    saveRoomCode(null);
    setRoom(null);
    setActiveTab('map');
    setSelectedTileId(null);
    setBankerDrawerOpen(false);
    try {
      if (window.location.search.includes('room=')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // ignore
    }
  };

  const handleToggleMute = () => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  };

  const handleSendReaction = (reaction: ReactionType) => {
    getSocket().emit('send_reaction', { reaction });
  };

  // Lobby or Landing view
  if (!room || room.status === 'lobby') {
    return (
      <>
        <Lobby
          room={room}
          connected={connected}
          defaultName={savedProfile.name}
          defaultAvatar={savedProfile.avatar}
          initialJoinCode={getRoomCodeFromUrl()}
          lanIps={lanIps}
          publicUrl={publicUrl}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onAddBot={() => emitAction('add_bot')}
          onRemoveBot={(botId) => emitAction('remove_bot', { botId })}
          onChangeAvatar={(avatar) => emitAction('change_avatar', { avatar })}
          onUpdateDistricts={(names) =>
            emitAction('update_districts', { names }, 'Semt isimleri güncellendi!')
          }
          onUpdateSettings={(maxTurns) =>
            emitAction('update_settings', { maxTurns })
          }
          onStartGame={() => emitAction('start_game')}
          onLeaveRoom={handleLeaveRoom}
        />
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-bold shadow-lg bg-[#2C3531] text-white">
            {toast.text}
          </div>
        )}
      </>
    );
  }

  // Game Over view
  if (room.status === 'finished') {
    return <GameOverScreen room={room} onLeaveRoom={handleLeaveRoom} />;
  }

  // Active Game view
  const me = room.players.find((p) => p.id === room.myPlayerId);
  const currentPlayer = room.players[room.currentTurnIndex];
  const isMyTurn = currentPlayer?.id === room.myPlayerId;
  const isBanker = me?.role === 'banker' && !me.bankrupt;
  const myRoleInfo = me?.role ? ROLE_INFO[me.role] : null;
  const selectedTile: TileState | null =
    selectedTileId !== null
      ? room.tiles.find((t) => t.id === selectedTileId) || null
      : null;

  const pendingIncomingCount =
    room.tradeOffers.filter(
      (o) => o.toPlayerId === room.myPlayerId && o.status === 'pending'
    ).length +
    room.loans.filter(
      (l) => l.lenderId === room.myPlayerId && l.status === 'pending'
    ).length;

  const pendingPactCount = room.secretPacts.filter(
    (p) => p.status === 'pending' && p.toPlayerId === room.myPlayerId
  ).length;

  const activeCardKey = room.activeCard
    ? `${room.turnNumber}_${room.activeCard.playerId}_${room.activeCard.card.id}`
    : '';
  const showCardModal = Boolean(room.activeCard && activeCardKey !== dismissedCardKey);

  const auditKey = room.lastAuditResult
    ? `${room.turnNumber}_${room.lastAuditResult.accuserId}_${room.lastAuditResult.message}`
    : '';
  const showAuditModal = Boolean(
    room.lastAuditResult && auditKey !== dismissedAuditKey
  );

  const openSideSection = (tab: SideTab) => {
    setActiveTab(tab);
    if (tab === 'chat' || tab === 'trade' || tab === 'menu') {
      setDesktopRightTab(tab);
    }
  };

  const turnControlsCard = (
    <div className="bg-white rounded-2xl p-3 border border-[#E8E1D5] shadow-xs space-y-2.5 shrink-0">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B7671]">
            Bakiyen
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-xl font-extrabold leading-tight ${
                (me?.cash ?? 0) < 0 ? 'text-[#D96B6B]' : 'text-[#2C3531]'
              }`}
            >
              {me?.cash ?? 0}M
            </span>
            {isBanker && room.bankerSecret && room.bankerSecret.stash > 0 && (
              <span
                className="px-1.5 py-0.5 rounded-md bg-[#2C3531] text-[#D4A359] text-[10px] font-extrabold"
                title="Gizli Kasa (sadece sen görürsün)"
              >
                +{room.bankerSecret.stash}M 🔒
              </span>
            )}
          </div>
        </div>

        {myRoleInfo && (
          <div className="text-right">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF7F2] border border-[#E3DACB] text-[11px] font-extrabold text-[#2C3531]">
              {myRoleInfo.badge} {myRoleInfo.name}
            </span>
            <div className="text-[10px] text-[#6B7671] mt-0.5">
              {myRoleInfo.shortDesc}
            </div>
          </div>
        )}
      </div>

      {/* Prominent Current-Tile Purchase / Auction Banner during post_roll */}
      {isMyTurn && room.turnPhase === 'post_roll' && (() => {
        const standingTile = room.tiles[currentPlayer.position];
        const canBuyStanding =
          standingTile &&
          (standingTile.type === 'district' || standingTile.type === 'transit') &&
          standingTile.owners.length === 0 &&
          standingTile.price !== undefined;
        const aucTile =
          room.bankAuctionTileId !== null
            ? room.tiles[room.bankAuctionTileId]
            : null;
        const canBuyAuction =
          aucTile && aucTile.owners.length === 0 && aucTile.price !== undefined;

        if (!canBuyStanding && !canBuyAuction) return null;

        return (
          <div className="p-2.5 rounded-xl bg-[#EBF2EE] border border-[#C8DED2] space-y-2">
            {canBuyStanding && standingTile && standingTile.price && (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-[#4B6B5E]">
                    Sahipsiz Mülk Fırsatı
                  </div>
                  <div className="text-xs font-extrabold text-[#2C3531] truncate">
                    {standingTile.name} — {standingTile.price}M
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={((me?.cash || 0) + (room.bankerSecret?.stash || 0)) < standingTile.price}
                    onClick={() => emitAction('buy_tile', { tileId: standingTile.id, isAuction: false })}
                    className="px-3 py-1.5 rounded-lg bg-[#5F8575] hover:bg-[#4B6B5E] disabled:opacity-40 text-white text-xs font-extrabold"
                  >
                    Satın Al
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTileId(standingTile.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-white text-[#8A6120] border border-[#EEDAB8] text-xs font-bold"
                  >
                    Ortaklık
                  </button>
                </div>
              </div>
            )}
            {canBuyAuction && aucTile && aucTile.price && (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-[#8A6120]">
                    🏛️ Banka İhalesi (%20 İndirim)
                  </div>
                  <div className="text-xs font-extrabold text-[#2C3531] truncate">
                    {aucTile.name} — {Math.round(aucTile.price * 0.8)}M
                  </div>
                </div>
                <button
                  type="button"
                  disabled={((me?.cash || 0) + (room.bankerSecret?.stash || 0)) < Math.round(aucTile.price * 0.8)}
                  onClick={() => emitAction('buy_tile', { tileId: aucTile.id, isAuction: true })}
                  className="px-3 py-1.5 rounded-lg bg-[#D4A359] hover:bg-[#B8873D] disabled:opacity-40 text-white text-xs font-extrabold shrink-0"
                >
                  İhaleden Al
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Big Primary CTA: ZAR AT / KEFALET / TURU BİTİR */}
      <div className="flex gap-2">
        {isMyTurn && room.turnPhase === 'waiting_roll' && (me?.jailTurns || 0) > 0 && (
          <button
            type="button"
            onClick={() => emitAction('pay_bail')}
            disabled={((me?.cash || 0) + (room.bankerSecret?.stash || 0)) < 250}
            className="px-3 py-3 rounded-xl bg-[#D4A359] hover:bg-[#B8873D] disabled:opacity-40 text-white text-xs font-extrabold flex items-center justify-center gap-1 shrink-0"
          >
            <Unlock className="w-4 h-4" />
            250M Kefalet
          </button>
        )}

        {isMyTurn && room.turnPhase === 'waiting_roll' ? (
          <button
            type="button"
            onClick={() => emitAction('roll_dice')}
            className="flex-1 py-3 rounded-xl bg-[#5F8575] hover:bg-[#4B6B5E] active:scale-[0.99] text-white text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 transition-all"
          >
            <Dices className="w-5 h-5" />
            {(me?.jailTurns || 0) > 0
              ? `ÇİFT ZARLA ÇIKMAYI DENE (${me?.jailTurns} TUR)`
              : 'ZAR AT (2 ZAR)'}
          </button>
        ) : isMyTurn && room.turnPhase === 'post_roll' && room.doubleBonusRoll ? (
          <button
            type="button"
            onClick={() => emitAction('roll_dice')}
            className="flex-1 py-3 rounded-xl bg-[#D4A359] hover:bg-[#B8873D] active:scale-[0.99] text-white text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 transition-all"
          >
            <Dices className="w-5 h-5" />
            ÇİFT ATTIN! TEKRAR ZAR AT ({me?.consecutiveDoubles || 1}/3)
          </button>
        ) : isMyTurn && room.turnPhase === 'post_roll' ? (
          <button
            type="button"
            onClick={() => emitAction('end_turn')}
            className="flex-1 py-3 rounded-xl bg-[#2C3531] hover:bg-[#1E2522] active:scale-[0.99] text-white text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 transition-all"
          >
            <CheckCircle2 className="w-5 h-5 text-[#D4A359]" />
            TURU BİTİR
          </button>
        ) : (
          <div className="flex-1 py-2.5 px-3 rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#6B7671] truncate">
              {currentPlayer?.avatar} {currentPlayer?.name}{' '}
              {!currentPlayer?.isBot && !currentPlayer?.connected
                ? '(Bağlantı koptu)'
                : 'oynuyor...'}
            </span>
            {me?.isHost &&
              currentPlayer &&
              !currentPlayer.isBot &&
              !currentPlayer.connected && (
                <button
                  type="button"
                  onClick={() => emitAction('skip_disconnected_turn')}
                  className="px-2.5 py-1 rounded-lg bg-[#D4A359] text-white text-[10px] font-extrabold shrink-0"
                >
                  ⏭️ Sırayı Atla
                </button>
              )}
          </div>
        )}
      </div>

      {/* Quick Strategic Actions: Ortaklık, Fısılda, Bankacıyı Denetle */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setTradeInitSection('partner');
            openSideSection('trade');
          }}
          className="py-2 px-2 rounded-xl bg-[#FBF3E4] hover:bg-[#F5E6C8] text-[#8A6120] border border-[#EEDAB8] text-[11px] font-extrabold flex items-center justify-center gap-1"
        >
          <Handshake className="w-3.5 h-3.5 shrink-0" />
          Ortaklık
        </button>
        <button
          type="button"
          onClick={() => {
            setChatInitMode('whisper');
            openSideSection('chat');
          }}
          className="py-2 px-2 rounded-xl bg-[#FAF7F2] hover:bg-[#EFE9DF] text-[#2C3531] border border-[#E3DACB] text-[11px] font-extrabold flex items-center justify-center gap-1"
        >
          <Lock className="w-3.5 h-3.5 shrink-0 text-[#5F8575]" />
          Fısılda
        </button>
        <button
          type="button"
          disabled={!isMyTurn || isBanker || Boolean(room.rescue)}
          onClick={() => emitAction('audit_banker')}
          className="py-2 px-2 rounded-xl bg-[#FCECEC] hover:bg-[#F8DADA] disabled:opacity-40 text-[#BD4F4F] border border-[#F2CACA] text-[11px] font-extrabold flex items-center justify-center gap-1"
          title={
            isBanker
              ? 'Bankacı kendini denetleyemez'
              : !isMyTurn
              ? 'Sadece kendi sıranda denetleyebilirsin'
              : 'Bankacı son 3 turda para çaldıysa yakala!'
          }
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          Denetle
        </button>
      </div>

      {/* Quick Reactions Row */}
      <div className="flex items-center justify-between pt-0.5">
        <span className="text-[10px] font-bold text-[#8C9590]">
          Hızlı Tepki:
        </span>
        <div className="flex gap-1">
          {(
            [
              ['clap', '👏'],
              ['tomato', '🍅'],
              ['money', '💸'],
              ['spy', '🕵️'],
            ] as [ReactionType, string][]
          ).map(([type, emoji]) => (
            <button
              key={type}
              type="button"
              onClick={() => handleSendReaction(type)}
              className="w-7 h-7 rounded-lg bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#E8E1D5] text-sm flex items-center justify-center active:scale-90 transition-transform"
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const renderSidePanelContent = (tab: SideTab) => {
    if (tab === 'trade') {
      return (
        <TradeTab
          room={room}
          initialSection={tradeInitSection}
          onProposePartnership={(toPlayerId, tileId, targetShare, customPrice) =>
            emitAction(
              'propose_partnership',
              { toPlayerId, tileId, targetShare, customPrice },
              'Ortaklık teklifi gönderildi!'
            )
          }
          onProposeSecretSale={(toPlayerId, tileId, price) =>
            emitAction(
              'propose_secret_sale',
              { toPlayerId, tileId, price },
              'Gizli hisse teklifi sessizce iletildi!'
            )
          }
          onProposeFullSale={(toPlayerId, tileId, price) =>
            emitAction(
              'propose_full_sale',
              { toPlayerId, tileId, price },
              'Tam tapu satış teklifi gönderildi!'
            )
          }
          onProposeBuyRequest={(toPlayerId, tileId, price) =>
            emitAction(
              'propose_buy_request',
              { toPlayerId, tileId, price },
              'Satın alma teklifi gönderildi!'
            )
          }
          onRespondTrade={(offerId, accept) =>
            emitAction('respond_trade', { offerId, accept })
          }
          onRequestLoan={(lenderId, amount) =>
            emitAction(
              'request_loan',
              { lenderId, amount },
              'Senet talebi gönderildi!'
            )
          }
          onRespondLoan={(loanId, accept) =>
            emitAction('respond_loan', { loanId, accept })
          }
        />
      );
    }
    if (tab === 'properties') {
      return (
        <PropertiesTab
          room={room}
          onSelectTile={(tile) => setSelectedTileId(tile.id)}
          onBuildHouse={(tileId) => emitAction('build_house', { tileId })}
          onSellShareBank={(tileId) => emitAction('sell_share_bank', { tileId })}
        />
      );
    }
    if (tab === 'chat') {
      return (
        <ChatTab
          room={room}
          initialMode={chatInitMode}
          onSendChat={(text) => emitAction('send_chat', { text })}
          onSendWhisper={(toPlayerId, text, bribeAmount, pactType) =>
            emitAction(
              'send_whisper',
              { toPlayerId, text, bribeAmount, pactType },
              pactType ? 'Gizli anlaşma fısıltısı gönderildi!' : 'Fısıltı gönderildi!'
            )
          }
          onRespondPact={(pactId, accept) =>
            emitAction('respond_pact', { pactId, accept })
          }
          onSendReaction={handleSendReaction}
        />
      );
    }
    return (
      <MenuTab
        room={room}
        muted={muted}
        lanIps={lanIps}
        publicUrl={publicUrl}
        onToggleMute={handleToggleMute}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  };

  // Compact horizontal "Oyuncu Önü" dock placed directly below the centered 1:1 square board on Desktop
  // Width matches the exact square board width (w-full inside center column!)
  const desktopPlayerDock = (
    <div className="w-full bg-white rounded-2xl px-3 py-2 border border-[#E8E1D5] shadow-sm space-y-1.5 shrink-0">
      {/* Unowned Property / Auction Quick Opportunity Banner */}
      {isMyTurn && room.turnPhase === 'post_roll' && (() => {
        const standingTile = room.tiles[currentPlayer.position];
        const canBuyStanding =
          standingTile &&
          (standingTile.type === 'district' || standingTile.type === 'transit') &&
          standingTile.owners.length === 0 &&
          standingTile.price !== undefined;
        const aucTile =
          room.bankAuctionTileId !== null
            ? room.tiles[room.bankAuctionTileId]
            : null;
        const canBuyAuction =
          aucTile && aucTile.owners.length === 0 && aucTile.price !== undefined;

        if (!canBuyStanding && !canBuyAuction) return null;

        return (
          <div className="px-3 py-1.5 rounded-xl bg-[#EBF2EE] border border-[#C8DED2] flex flex-wrap items-center justify-between gap-2">
            {canBuyStanding && standingTile && standingTile.price && (
              <div className="flex items-center justify-between gap-2 flex-1 min-w-[240px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold text-[#4B6B5E] shrink-0">
                    🏷️ Sahipsiz Mülk:
                  </span>
                  <span className="text-xs font-extrabold text-[#2C3531] truncate">
                    {standingTile.name} ({standingTile.price}M)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={((me?.cash || 0) + (room.bankerSecret?.stash || 0)) < standingTile.price}
                    onClick={() => emitAction('buy_tile', { tileId: standingTile.id, isAuction: false })}
                    className="px-3 py-1 rounded-lg bg-[#5F8575] hover:bg-[#4B6B5E] disabled:opacity-40 text-white text-xs font-extrabold"
                  >
                    Satın Al
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTileId(standingTile.id)}
                    className="px-2.5 py-1 rounded-lg bg-white text-[#8A6120] border border-[#EEDAB8] text-xs font-bold"
                  >
                    Ortaklık
                  </button>
                </div>
              </div>
            )}
            {canBuyAuction && aucTile && aucTile.price && (
              <div className="flex items-center justify-between gap-2 flex-1 min-w-[220px]">
                <span className="text-xs font-extrabold text-[#8A6120] truncate">
                  🏛️ İhale (%20 İnd.): {aucTile.name} ({Math.round(aucTile.price * 0.8)}M)
                </span>
                <button
                  type="button"
                  disabled={((me?.cash || 0) + (room.bankerSecret?.stash || 0)) < Math.round(aucTile.price * 0.8)}
                  onClick={() => emitAction('buy_tile', { tileId: aucTile.id, isAuction: true })}
                  className="px-3 py-1 rounded-lg bg-[#D4A359] hover:bg-[#B8873D] disabled:opacity-40 text-white text-xs font-extrabold shrink-0"
                >
                  İhaleden Al
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Main Single-Row Tabletop Cockpit: Balance/Role | Quick Strategy | Primary Turn CTA (Right-Hand Side!) */}
      <div className="flex items-center gap-2">
        {/* Left: Balance & Role */}
        <div className="shrink-0 min-w-[104px]">
          <div className="flex items-baseline gap-1">
            <span
              className={`text-base xl:text-lg font-extrabold leading-none ${
                (me?.cash ?? 0) < 0 ? 'text-[#D96B6B]' : 'text-[#2C3531]'
              }`}
            >
              {me?.cash ?? 0}M
            </span>
            {isBanker && room.bankerSecret && room.bankerSecret.stash > 0 && (
              <span
                className="px-1.5 py-0.5 rounded-md bg-[#2C3531] text-[#D4A359] text-[9.5px] font-extrabold"
                title="Gizli Kasa (sadece sen görürsün)"
              >
                +{room.bankerSecret.stash}M 🔒
              </span>
            )}
          </div>
          {myRoleInfo && (
            <div className="text-[10.5px] font-bold text-[#5E6A64] mt-0.5 flex items-center gap-1">
              <span>{myRoleInfo.badge}</span>
              <span className="truncate">{myRoleInfo.name}</span>
            </div>
          )}
        </div>

        {/* Middle: Quick Strategic Actions (Ortaklık, Fısılda, Denetle) */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setTradeInitSection('partner');
              openSideSection('trade');
            }}
            className="px-2 xl:px-2.5 py-2 rounded-xl bg-[#FBF3E4] hover:bg-[#F5E6C8] text-[#8A6120] border border-[#EEDAB8] text-[11px] font-extrabold flex items-center gap-1"
            title="Ortaklık Teklif Et"
          >
            <Handshake className="w-3.5 h-3.5 shrink-0" />
            <span>Ortaklık</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setChatInitMode('whisper');
              openSideSection('chat');
            }}
            className="px-2 xl:px-2.5 py-2 rounded-xl bg-[#FAF7F2] hover:bg-[#EFE9DF] text-[#2C3531] border border-[#E3DACB] text-[11px] font-extrabold flex items-center gap-1"
            title="Gizli Fısılda"
          >
            <Lock className="w-3.5 h-3.5 shrink-0 text-[#5F8575]" />
            <span>Fısılda</span>
          </button>
          <button
            type="button"
            disabled={!isMyTurn || isBanker || Boolean(room.rescue)}
            onClick={() => emitAction('audit_banker')}
            className="px-2 xl:px-2.5 py-2 rounded-xl bg-[#FCECEC] hover:bg-[#F8DADA] disabled:opacity-40 text-[#BD4F4F] border border-[#F2CACA] text-[11px] font-extrabold flex items-center gap-1"
            title={
              isBanker
                ? 'Bankacı kendini denetleyemez'
                : !isMyTurn
                ? 'Sadece kendi sıranda denetleyebilirsin'
                : 'Bankacı son 3 turda para çaldıysa yakala!'
            }
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Denetle</span>
          </button>
        </div>

        {/* Right: Primary Turn Button (ZAR AT / KEFALET / TURU BİTİR — Right-Hand Mouse Zone!) */}
        <div className="flex-1 flex items-center gap-1.5 min-w-[165px]">
          {isMyTurn && room.turnPhase === 'waiting_roll' && (me?.jailTurns || 0) > 0 && (
            <button
              type="button"
              onClick={() => emitAction('pay_bail')}
              disabled={((me?.cash || 0) + (room.bankerSecret?.stash || 0)) < 250}
              className="px-2.5 py-2 rounded-xl bg-[#D4A359] hover:bg-[#B8873D] disabled:opacity-40 text-white text-[11px] font-extrabold flex items-center justify-center gap-1 shrink-0"
            >
              <Unlock className="w-3.5 h-3.5" />
              250M
            </button>
          )}

          {isMyTurn && room.turnPhase === 'waiting_roll' ? (
            <button
              type="button"
              onClick={() => emitAction('roll_dice')}
              className="flex-1 py-2 px-3 rounded-xl bg-[#5F8575] hover:bg-[#4B6B5E] active:scale-[0.99] text-white text-xs xl:text-sm font-extrabold shadow-sm flex items-center justify-center gap-1.5 transition-all"
            >
              <Dices className="w-4 h-4 xl:w-5 xl:h-5 shrink-0" />
              <span className="truncate">
                {(me?.jailTurns || 0) > 0
                  ? `ÇİFT ZARLA ÇIK (${me?.jailTurns})`
                  : 'ZAR AT (2 ZAR)'}
              </span>
            </button>
          ) : isMyTurn && room.turnPhase === 'post_roll' && room.doubleBonusRoll ? (
            <button
              type="button"
              onClick={() => emitAction('roll_dice')}
              className="flex-1 py-2 px-3 rounded-xl bg-[#D4A359] hover:bg-[#B8873D] active:scale-[0.99] text-white text-xs xl:text-sm font-extrabold shadow-sm flex items-center justify-center gap-1.5 transition-all"
            >
              <Dices className="w-4 h-4 xl:w-5 xl:h-5 shrink-0" />
              <span className="truncate">
                ÇİFT! TEKRAR AT ({me?.consecutiveDoubles || 1}/3)
              </span>
            </button>
          ) : isMyTurn && room.turnPhase === 'post_roll' ? (
            <button
              type="button"
              onClick={() => emitAction('end_turn')}
              className="flex-1 py-2 px-3 rounded-xl bg-[#2C3531] hover:bg-[#1E2522] active:scale-[0.99] text-white text-xs xl:text-sm font-extrabold shadow-sm flex items-center justify-center gap-1.5 transition-all"
            >
              <CheckCircle2 className="w-4 h-4 xl:w-5 xl:h-5 text-[#D4A359] shrink-0" />
              <span>TURU BİTİR</span>
            </button>
          ) : (
            <div className="flex-1 py-2 px-3 rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] flex items-center justify-between gap-2 min-w-0">
              <span className="text-xs font-bold text-[#6B7671] truncate">
                {currentPlayer?.avatar} {currentPlayer?.name}{' '}
                {!currentPlayer?.isBot && !currentPlayer?.connected
                  ? '(Bağlantı koptu)'
                  : 'oynuyor...'}
              </span>
              {me?.isHost &&
                currentPlayer &&
                !currentPlayer.isBot &&
                !currentPlayer.connected && (
                  <button
                    type="button"
                    onClick={() => emitAction('skip_disconnected_turn')}
                    className="px-2.5 py-1 rounded-lg bg-[#D4A359] text-white text-[10px] font-extrabold shrink-0"
                  >
                    ⏭️ Sırayı Atla
                  </button>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#EFEAE0] flex justify-center">
      {/* Mobile-First Frame (<1024px) that expands into a Centered 3-Column Tabletop on Desktop (>=1024px) */}
      <div className="w-full max-w-lg lg:max-w-[1600px] min-h-screen lg:h-screen lg:overflow-hidden bg-[#FAF7F2] flex flex-col shadow-xl border-x border-[#E5DDD0] relative">
        {/* DISCONNECTED BANNER */}
        {!connected && (
          <div className="bg-[#D96B6B] text-white text-[11px] font-bold py-1.5 px-3 sticky top-0 z-40 flex items-center justify-between gap-2 shrink-0">
            <span>⚠️ Sunucu bağlantısı koptu — yeniden bağlanılıyor...</span>
            <button
              type="button"
              onClick={() => {
                const s = getSocket();
                if (!s.connected) s.connect();
              }}
              className="px-2 py-0.5 rounded-md bg-white/20 hover:bg-white/30 text-[10px] font-extrabold shrink-0"
            >
              🔄 Yenile
            </button>
          </div>
        )}

        {/* TOP BAR: Compact Mobile Header + Slim Desktop Header */}
        <header className="bg-white border-b border-[#E8E1D5] px-3 lg:px-5 pt-2.5 pb-2 lg:py-1.5 space-y-2 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4 sticky top-0 z-30 shrink-0">
          <div className="flex items-center justify-between lg:justify-start lg:gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-xs lg:text-sm font-extrabold text-[#2C3531] tracking-tight">
                Karanlık Masa
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E3DACB] text-[10px] lg:text-[11px] font-extrabold text-[#5F8575]">
                #{room.roomCode}
              </span>
            </div>

            {/* Mobile-only right buttons */}
            <div className="flex items-center gap-1.5 lg:hidden">
              {isBanker && room.bankerSecret && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('banker');
                    setBankerDrawerOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-full bg-[#2C3531] text-[#FBF3E4] text-[10px] font-extrabold flex items-center gap-1 shadow-xs active:scale-95 transition-transform"
                >
                  <Landmark className="w-3 h-3 text-[#D4A359]" />
                  Bankacı Paneli
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleMute}
                className="p-1.5 rounded-full bg-[#FAF7F2] border border-[#E3DACB] text-[#5E6A64]"
                aria-label="Sesi aç/kapat"
              >
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#D96B6B]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#5F8575]" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile-only Horizontal Player Summary Strip (Desktop displays players in Left Panel!) */}
          <div className="flex lg:hidden gap-1.5 overflow-x-auto pb-0.5">
            {room.players.map((p, idx) => {
              const active = idx === room.currentTurnIndex;
              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-xl border shrink-0 transition-all ${
                    p.bankrupt
                      ? 'bg-[#F5F2EC] border-[#E5DDD0] opacity-50 line-through'
                      : active
                      ? 'bg-[#EBF2EE] border-[#5F8575] shadow-xs'
                      : 'bg-[#FAF7F2] border-[#ECE4D8]'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-full bg-white flex items-center justify-center text-xs border-2 shrink-0"
                    style={{ borderColor: p.color }}
                  >
                    {p.avatar}
                  </span>
                  <div className="leading-tight">
                    <div className="text-[10px] font-extrabold text-[#2C3531] max-w-[66px] truncate flex items-center gap-0.5">
                      {p.name.replace(' (Bot)', '')}
                      {p.role === 'banker' && <span title="Bankacı">🏦</span>}
                      {p.jailTurns > 0 && <span title="Hapiste">⛓️</span>}
                    </div>
                    <div
                      className={`text-[10px] font-bold ${
                        p.cash < 0 ? 'text-[#D96B6B]' : 'text-[#5F8575]'
                      }`}
                    >
                      {p.cash}M
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop-only Subtle Center Status Strip */}
          <div className="hidden lg:flex items-center gap-2 text-xs font-bold text-[#5E6A64]">
            <span className="px-2.5 py-1 rounded-full bg-[#FAF7F2] border border-[#E8E1D5] text-[#2C3531]">
              {room.maxTurns === 0
                ? `Tur ${room.turnNumber} (∞)`
                : `Tur ${room.turnNumber}/${room.maxTurns}`}
            </span>
            <span
              className={`px-2.5 py-1 rounded-full ${
                room.currentSalary < 200
                  ? 'bg-[#FCECEC] text-[#D96B6B]'
                  : 'bg-[#EBF2EE] text-[#5F8575]'
              }`}
            >
              Başlangıç Maaşı: {room.currentSalary}M
            </span>
            {currentPlayer && (
              <span className="px-2.5 py-1 rounded-full bg-[#FBF3E4] border border-[#EEDAB8] text-[#8A6120]">
                Sıra: {currentPlayer.avatar} {currentPlayer.name}
              </span>
            )}
          </div>

          {/* Desktop-only right buttons */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            {isBanker && room.bankerSecret && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('banker');
                  setBankerDrawerOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#2C3531] hover:bg-[#1E2522] text-[#FBF3E4] text-xs font-extrabold flex items-center gap-1.5 shadow-xs active:scale-95 transition-transform"
              >
                <Landmark className="w-3.5 h-3.5 text-[#D4A359]" />
                Bankacı Paneli
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleMute}
              className="p-1.5 rounded-full bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#E3DACB] text-[#5E6A64]"
              aria-label="Sesi aç/kapat"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-[#D96B6B]" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#5F8575]" />
              )}
            </button>
          </div>
        </header>

        {/* MAIN CONTENT AREA: Mobile 5-Tab Flow (<1024px) + Symmetric 1:1 Square Desktop Tabletop (>=1024px) */}
        <main className="flex-1 min-h-0 px-1.5 sm:px-3 pt-2 pb-20 lg:px-3.5 lg:py-2.5 overflow-y-auto lg:overflow-hidden lg:grid desktop-tabletop-grid lg:gap-3.5">
          {/* MOBILE VIEW (< 1024px) — 100% untouched vertical flow */}
          <div className="lg:hidden space-y-2.5">
            {activeTab === 'map' && (
              <>
                <BoardGrid
                  room={room}
                  displayPositions={displayPositions}
                  diceAnimating={diceAnimating}
                  onSelectTile={(tile) => setSelectedTileId(tile.id)}
                  onBuyTile={(tileId, isAuction) =>
                    emitAction('buy_tile', { tileId, isAuction })
                  }
                  onOpenNewsArchive={() => setNewsArchiveOpen(true)}
                />
                {turnControlsCard}
              </>
            )}
            {activeTab !== 'map' && renderSidePanelContent(activeTab)}
          </div>

          {/* DESKTOP LEFT PANEL (>= 1024px): Masadakiler (Players) + Tapularım */}
          <aside className="hidden lg:flex flex-col gap-3 min-h-0 h-full">
            {/* Players List Card */}
            <div className="bg-white rounded-2xl p-3 border border-[#E8E1D5] shadow-xs space-y-2 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6B7671]">
                  Masadakiler ({room.players.length})
                </span>
                <span className="text-[10px] font-bold text-[#5F8575]">Canlı</span>
              </div>
              <div className="space-y-1.5 max-h-[250px] overflow-y-auto pr-0.5">
                {room.players.map((p, idx) => {
                  const active = idx === room.currentTurnIndex;
                  const propCount = room.tiles.filter((t) =>
                    t.owners.some((o) => o.playerId === p.id)
                  ).length;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-all ${
                        p.bankrupt
                          ? 'bg-[#F5F2EC] border-[#E5DDD0] opacity-50 line-through'
                          : active
                          ? 'bg-[#EBF2EE] border-[#5F8575] shadow-xs'
                          : 'bg-[#FAF7F2] border-[#ECE4D8]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-base border-2 shrink-0"
                          style={{ borderColor: p.color }}
                        >
                          {p.avatar}
                        </span>
                        <div className="min-w-0 leading-tight">
                          <div className="text-xs font-extrabold text-[#2C3531] truncate flex items-center gap-1">
                            {p.name.replace(' (Bot)', '')}
                            {p.id === room.myPlayerId && (
                              <span className="text-[9px] px-1 py-0.2 rounded bg-[#FBF3E4] text-[#9E722C]">
                                Sen
                              </span>
                            )}
                            {p.role === 'banker' && <span title="Bankacı">🏦</span>}
                            {p.jailTurns > 0 && <span title={`Hapiste (${p.jailTurns} tur)`}>⛓️</span>}
                          </div>
                          <div className="text-[10px] text-[#6B7671] font-semibold mt-0.5">
                            {propCount} tapu{active ? ' • Sıra onda' : ''}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`text-xs font-extrabold shrink-0 ${
                          p.cash < 0 ? 'text-[#D96B6B]' : 'text-[#5F8575]'
                        }`}
                      >
                        {p.cash}M
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tapularım (Always Accessible on Left Rail!) */}
            <div className="flex-1 min-h-0 flex flex-col bg-[#FAF7F2] rounded-2xl border border-[#E5DDD0] overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
                {renderSidePanelContent('properties')}
              </div>
            </div>
          </aside>

          {/* DESKTOP CENTER COLUMN (>= 1024px): True 1:1 Square 11x11 Board + Aligned "Oyuncu Önü" Dock */}
          <section className="hidden lg:flex flex-col items-center justify-between gap-2 min-h-0 h-full overflow-hidden">
            <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
              <BoardGrid
                room={room}
                displayPositions={displayPositions}
                diceAnimating={diceAnimating}
                onSelectTile={(tile) => setSelectedTileId(tile.id)}
                onBuyTile={(tileId, isAuction) =>
                  emitAction('buy_tile', { tileId, isAuction })
                }
                onOpenNewsArchive={() => setNewsArchiveOpen(true)}
              />
            </div>
            {desktopPlayerDock}
          </section>

          {/* DESKTOP RIGHT PANEL (>= 1024px): Full-Height Live Sohbet/Fısılda, Ticaret & Menü */}
          <aside className="hidden lg:flex flex-col min-h-0 h-full bg-[#FAF7F2] rounded-2xl border border-[#E5DDD0] overflow-hidden">
            <div className="grid grid-cols-3 gap-1 bg-white p-1.5 border-b border-[#E8E1D5] shrink-0">
              {(
                [
                  {
                    id: 'chat' as DesktopRightTab,
                    label: 'Sohbet',
                    icon: MessageCircle,
                    badge: pendingPactCount,
                  },
                  {
                    id: 'trade' as DesktopRightTab,
                    label: 'Ticaret',
                    icon: Handshake,
                    badge: pendingIncomingCount,
                  },
                  {
                    id: 'menu' as DesktopRightTab,
                    label: 'Menü',
                    icon: Menu,
                    badge: 0,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = desktopRightTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      if (tab.id === 'chat') setChatInitMode('public');
                      if (tab.id === 'trade') setTradeInitSection('offers');
                      openSideSection(tab.id);
                    }}
                    className={`py-2 px-1.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 relative transition-colors ${
                      active
                        ? 'bg-[#EBF2EE] text-[#5F8575]'
                        : 'text-[#7A847F] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                    {tab.badge > 0 && (
                      <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#D96B6B] text-white text-[9px] font-extrabold flex items-center justify-center">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3">
              {renderSidePanelContent(desktopRightTab)}
            </div>
          </aside>
        </main>

        {/* BOTTOM NAVIGATION: 5 TABS (Mobile-only, hidden on Desktop >= 1024px) */}
        <nav className="lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg bg-white border-t border-[#E8E1D5] px-2 py-1.5 grid grid-cols-5 z-30">
          {(
            [
              { id: 'map' as NavTab, label: 'Harita', icon: MapIcon, badge: 0 },
              {
                id: 'trade' as NavTab,
                label: 'Ticaret',
                icon: Handshake,
                badge: pendingIncomingCount,
              },
              {
                id: 'properties' as NavTab,
                label: 'Tapularım',
                icon: Building2,
                badge: 0,
              },
              {
                id: 'chat' as NavTab,
                label: 'Sohbet',
                icon: MessageCircle,
                badge: pendingPactCount,
              },
              { id: 'menu' as NavTab, label: 'Menü', icon: Menu, badge: 0 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === 'chat') setChatInitMode('public');
                  if (tab.id === 'trade') setTradeInitSection('offers');
                  setActiveTab(tab.id);
                }}
                className={`flex flex-col items-center justify-center py-1 rounded-xl relative transition-colors ${
                  active ? 'text-[#5F8575] bg-[#EBF2EE]/60' : 'text-[#7A847F]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-bold mt-0.5">{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="absolute top-0.5 right-3 min-w-[15px] h-[15px] px-1 rounded-full bg-[#D96B6B] text-white text-[9px] font-extrabold flex items-center justify-center">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* MODALS & OVERLAYS */}
        {selectedTile && (
          <TileModal
            tile={selectedTile}
            room={room}
            onClose={() => setSelectedTileId(null)}
            onBuyTile={(tileId, isAuction) =>
              emitAction('buy_tile', { tileId, isAuction })
            }
            onBuildHouse={(tileId) => emitAction('build_house', { tileId })}
            onProposePartnership={(toPlayerId, tileId, targetShare, customPrice) =>
              emitAction(
                'propose_partnership',
                { toPlayerId, tileId, targetShare, customPrice },
                'Ortaklık teklifi gönderildi!'
              )
            }
            onProposeSecretSale={(toPlayerId, tileId, price) =>
              emitAction(
                'propose_secret_sale',
                { toPlayerId, tileId, price },
                'Gizli hisse teklifi gönderildi!'
              )
            }
            onProposeFullSale={(toPlayerId, tileId, price) =>
              emitAction(
                'propose_full_sale',
                { toPlayerId, tileId, price },
                'Tam tapu satış teklifi gönderildi!'
              )
            }
            onProposeBuyRequest={(toPlayerId, tileId, price) =>
              emitAction(
                'propose_buy_request',
                { toPlayerId, tileId, price },
                'Satın alma teklifi gönderildi!'
              )
            }
            onSellHouse={(tileId) => emitAction('sell_house', { tileId })}
            onSellShareBank={(tileId) => emitAction('sell_share_bank', { tileId })}
          />
        )}

        {isBanker && room.bankerSecret && (
          <BankerDrawer
            open={bankerDrawerOpen}
            secret={room.bankerSecret}
            turnNumber={room.turnNumber}
            vaultDeficit={room.vaultDeficit}
            currentSalary={room.currentSalary}
            myCash={me?.cash ?? 0}
            players={room.players}
            activeTruces={room.secretPacts.filter(
              (p) =>
                p.type === 'audit_truce' &&
                p.status === 'active' &&
                p.fromPlayerId === room.myPlayerId
            )}
            onClose={() => setBankerDrawerOpen(false)}
            onEmbezzle={(mode) =>
              emitAction(
                'banker_embezzle',
                { mode },
                mode === 'small'
                  ? 'Gizli kasana +80M sızdırıldı (kimse görmedi)!'
                  : mode === 'large'
                  ? 'Gizli kasana +200M vurgun aktarıldı!'
                  : 'Gizli komisyon dönem sonu kesilmek üzere ayarlandı!'
              )
            }
            onLaunderStash={(amount) =>
              emitAction(
                'banker_launder_stash',
                { amount },
                'Gizli kasadan açık hesabına aktarıldı!'
              )
            }
            onCookBooks={() =>
              emitAction(
                'banker_cook_books',
                undefined,
                'Kayıtlar makyajlandı (Şüphe -%20, iz 1 tur kısaldı)'
              )
            }
            onRefundVault={() =>
              emitAction(
                'banker_refund_vault',
                undefined,
                'Kasaya 100M iade edildi, maaş dengesi güçlendirildi!'
              )
            }
          />
        )}

        {room.rescue && (
          <RescueModal
            room={room}
            onSellHouse={(tileId) => emitAction('sell_house', { tileId })}
            onSellShareBank={(tileId) => emitAction('sell_share_bank', { tileId })}
            onRequestLoan={(lenderId, amount) =>
              emitAction('request_loan', { lenderId, amount }, 'Acil borç talebi yollandı!')
            }
            onRespondLoan={(loanId, accept) =>
              emitAction('respond_loan', { loanId, accept })
            }
            onProposeFullSale={(toPlayerId, tileId, price) =>
              emitAction(
                'propose_full_sale',
                { toPlayerId, tileId, price },
                'Acil tapu satış teklifi gönderildi!'
              )
            }
            onProposeBuyRequest={(toPlayerId, tileId, price) =>
              emitAction(
                'propose_buy_request',
                { toPlayerId, tileId, price },
                'Acil satın alma teklifi gönderildi!'
              )
            }
            onRespondTrade={(offerId, accept) =>
              emitAction('respond_trade', { offerId, accept })
            }
            onDeclareBankruptcy={() => emitAction('declare_bankruptcy')}
          />
        )}

        {showCardModal && room.activeCard && (
          <CardModal
            activeCard={room.activeCard}
            onDismiss={() => setDismissedCardKey(activeCardKey)}
          />
        )}

        {showAuditModal && room.lastAuditResult && (
          <AuditResultModal
            result={room.lastAuditResult}
            onDismiss={() => setDismissedAuditKey(auditKey)}
          />
        )}

        <NewsArchiveModal
          open={newsArchiveOpen}
          news={room.news}
          onClose={() => setNewsArchiveOpen(false)}
        />

        <FloatingReactions items={reactions} />

        {/* Toast feedback */}
        {toast && (
          <div
            className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-bold shadow-lg max-w-[340px] text-center ${
              toast.type === 'error'
                ? 'bg-[#D96B6B] text-white'
                : 'bg-[#2C3531] text-white'
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>
    </div>
  );
}
