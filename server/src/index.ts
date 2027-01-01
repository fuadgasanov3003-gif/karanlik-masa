import express from 'express';
import http from 'http';
import cors from 'cors';
import os from 'os';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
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
  declareBankruptcy,
  endTurn,
  genId,
  joinRoom,
  payBail,
  proposeBuyRequest,
  proposeFullSale,
  proposePartnership,
  proposeSecretSale,
  removeBot,
  requestLoan,
  respondLoan,
  respondPact,
  respondTradeOffer,
  rollDice,
  sellHouse,
  sellShareToBank,
  sendPublicChat,
  sendWhisper,
  skipDisconnectedTurn,
  startGame,
  updateDistrictNames,
  updateGameSettings,
} from './gameEngine.js';
import { RoomManager } from './roomManager.js';
import { FloatingReactionEvent, PactType, ReactionType } from '../../shared/types.js';

const PORT = Number(process.env.PORT) || 3001;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = fs.existsSync(path.join(process.cwd(), 'package.json'))
  ? process.cwd()
  : path.resolve(__dirname, '..', '..');
const CLIENT_DIST = path.join(PROJECT_ROOT, 'dist', 'client');
const PUBLIC_URL_FILE = path.join(PROJECT_ROOT, '.public-url.txt');

const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json());

function getPreferredLanIps(): string[] {
  const nets = os.networkInterfaces();
  const wifiOrLan: string[] = [];
  const fallback: string[] = [];

  for (const name of Object.keys(nets)) {
    const lowerName = name.toLowerCase();
    const isVirtual =
      lowerName.includes('radmin') ||
      lowerName.includes('hamachi') ||
      lowerName.includes('wsl') ||
      lowerName.includes('vethernet') ||
      lowerName.includes('docker') ||
      lowerName.includes('virtual') ||
      lowerName.includes('vmware') ||
      lowerName.includes('tailscale') ||
      lowerName.includes('loopback');

    for (const net of nets[name] || []) {
      if (net.family !== 'IPv4' || net.internal) continue;
      if (net.address.startsWith('169.254.') || net.address.startsWith('26.')) continue;

      if (!isVirtual && (net.address.startsWith('192.168.') || net.address.startsWith('10.'))) {
        wifiOrLan.push(net.address);
      } else if (!isVirtual) {
        fallback.push(net.address);
      }
    }
  }
  return [...wifiOrLan, ...fallback];
}

function getActivePublicUrl(): string | null {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.trim();
  try {
    if (fs.existsSync(PUBLIC_URL_FILE)) {
      const content = fs.readFileSync(PUBLIC_URL_FILE, 'utf8').trim();
      if (content.startsWith('https://')) return content;
    }
  } catch {
    // ignore
  }
  return null;
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, game: 'Karanlik Masa', time: Date.now() });
});

app.get('/api/lan-info', (_req, res) => {
  res.json({
    ips: getPreferredLanIps(),
    port: PORT,
    frontendPort: PORT,
    publicUrl: getActivePublicUrl(),
  });
});

// Serve built production frontend directly on port 3001 (single-port LAN & Internet Tunnel support!)
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path === '/health') {
      return next();
    }
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingTimeout: 60000,
  pingInterval: 20000,
  transports: ['polling', 'websocket'],
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true,
  },
});

const roomManager = new RoomManager(io);

io.on('connection', (socket) => {
  socket.on(
    'create_room',
    (
      payload: {
        sessionId: string;
        name: string;
        avatar?: string;
        roomCode?: string;
      },
      ack?: (res: { ok: boolean; roomCode?: string; playerId?: string; error?: string }) => void
    ) => {
      if (!payload?.sessionId || !payload?.name?.trim()) {
        ack?.({ ok: false, error: 'İsim girmelisin.' });
        return;
      }
      const { room, playerId } = roomManager.createNewRoom(
        socket,
        payload.sessionId,
        payload.name,
        payload.avatar,
        payload.roomCode
      );
      roomManager.broadcastRoomState(room, 'pop');
      ack?.({ ok: true, roomCode: room.roomCode, playerId });
    }
  );

  socket.on(
    'join_room',
    (
      payload: {
        roomCode: string;
        sessionId: string;
        name: string;
        avatar?: string;
      },
      ack?: (res: { ok: boolean; roomCode?: string; playerId?: string; error?: string }) => void
    ) => {
      const code = (payload?.roomCode || '').trim().replace(/^#/, '').toUpperCase();
      const room = roomManager.getRoom(code);
      if (!room) {
        ack?.({ ok: false, error: `"${code}" kodlu oda bulunamadı.` });
        return;
      }
      const res = joinRoom(room, payload.sessionId, payload.name || 'Oyuncu', payload.avatar);
      if (!res.ok || !res.player) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      roomManager.bindSocket(socket, room.roomCode, res.player.id, payload.sessionId);
      roomManager.broadcastRoomState(room, 'pop');
      ack?.({ ok: true, roomCode: room.roomCode, playerId: res.player.id });
    }
  );

  socket.on(
    'reconnect_session',
    (
      payload: { roomCode: string; sessionId: string },
      ack?: (res: { ok: boolean; notFound?: boolean; error?: string }) => void
    ) => {
      const code = (payload?.roomCode || '').trim().replace(/^#/, '').toUpperCase();
      const room = roomManager.getRoom(code);
      if (!room) {
        ack?.({ ok: false, notFound: true, error: 'Oda artık mevcut değil.' });
        return;
      }
      const player = room.players.find((p) => p.sessionId === payload.sessionId);
      if (!player) {
        ack?.({ ok: false, notFound: true, error: 'Bu odada kayıtlı koltuğun bulunamadı.' });
        return;
      }
      player.connected = true;
      roomManager.bindSocket(socket, room.roomCode, player.id, payload.sessionId);
      roomManager.broadcastRoomState(room);
      ack?.({ ok: true });
    }
  );

  socket.on('sync_state', () => {
    const binding = roomManager.getBinding(socket.id);
    if (!binding) return;
    const room = roomManager.getRoom(binding.roomCode);
    if (!room) return;
    roomManager.broadcastRoomState(room);
  });

  socket.on('leave_room', () => {
    roomManager.leaveSocket(socket);
  });

  const withRoom = (
    handler: (
      room: NonNullable<ReturnType<RoomManager['getRoom']>>,
      playerId: string
    ) => { ok: boolean; error?: string; sound?: 'dice' | 'cash' | 'banker' | 'alarm' | 'card' | 'pop' },
    ack?: (res: { ok: boolean; error?: string }) => void
  ) => {
    try {
      const binding = roomManager.getBinding(socket.id);
      if (!binding) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Aktif bir odada değilsin.' });
        return;
      }
      const room = roomManager.getRoom(binding.roomCode);
      if (!room) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Oda bulunamadı.' });
        return;
      }
      const res = handler(room, binding.playerId);
      if (res.ok) {
        roomManager.broadcastRoomState(room, res.sound);
      }
      if (typeof ack === 'function') ack({ ok: res.ok, error: res.error });
    } catch (err) {
      console.error('[Socket Error]', err);
      if (typeof ack === 'function') {
        ack({ ok: false, error: 'İşlem sırasında geçici bir hata oluştu, tekrar dene.' });
      }
    }
  };

  socket.on('add_bot', (ack) => {
    withRoom((room, pid) => addBot(room, pid), ack);
  });

  socket.on('remove_bot', (payload: { botId?: string } | undefined, ack) => {
    withRoom((room, pid) => removeBot(room, pid, String(payload?.botId || '')), ack);
  });

  socket.on('update_districts', (payload: { names?: Record<number, string> } | undefined, ack) => {
    withRoom((room, pid) => updateDistrictNames(room, pid, payload?.names || {}), ack);
  });

  socket.on('update_settings', (payload: { maxTurns?: number } | undefined, ack) => {
    withRoom((room, pid) => updateGameSettings(room, pid, payload || {}), ack);
  });

  socket.on('change_avatar', (payload: { avatar?: string } | undefined, ack) => {
    withRoom((room, pid) => changeAvatar(room, pid, String(payload?.avatar || '')), ack);
  });

  socket.on('start_game', (ack) => {
    withRoom((room, pid) => startGame(room, pid), ack);
  });

  socket.on('roll_dice', (ack) => {
    withRoom((room, pid) => rollDice(room, pid), ack);
  });

  socket.on('pay_bail', (ack) => {
    withRoom((room, pid) => payBail(room, pid), ack);
  });

  socket.on('buy_tile', (payload: { tileId?: number; isAuction?: boolean } | undefined, ack) => {
    withRoom((room, pid) => buyTile(room, pid, Number(payload?.tileId), Boolean(payload?.isAuction)), ack);
  });

  socket.on('build_house', (payload: { tileId?: number } | undefined, ack) => {
    withRoom((room, pid) => buildHouse(room, pid, Number(payload?.tileId)), ack);
  });

  socket.on('end_turn', (ack) => {
    withRoom((room, pid) => endTurn(room, pid), ack);
  });

  socket.on('skip_disconnected_turn', (ack) => {
    withRoom((room, pid) => skipDisconnectedTurn(room, pid), ack);
  });

  socket.on(
    'propose_partnership',
    (
      payload:
        | {
            toPlayerId?: string;
            tileId?: number;
            targetShare?: number;
            customPrice?: number;
          }
        | undefined,
      ack
    ) => {
      withRoom(
        (room, pid) =>
          proposePartnership(
            room,
            pid,
            String(payload?.toPlayerId || ''),
            Number(payload?.tileId),
            Number(payload?.targetShare),
            payload?.customPrice
          ),
        ack
      );
    }
  );

  socket.on(
    'propose_secret_sale',
    (payload: { toPlayerId?: string; tileId?: number; price?: number } | undefined, ack) => {
      withRoom(
        (room, pid) =>
          proposeSecretSale(
            room,
            pid,
            String(payload?.toPlayerId || ''),
            Number(payload?.tileId),
            Number(payload?.price)
          ),
        ack
      );
    }
  );

  socket.on(
    'propose_full_sale',
    (payload: { toPlayerId?: string; tileId?: number; price?: number } | undefined, ack) => {
      withRoom(
        (room, pid) =>
          proposeFullSale(
            room,
            pid,
            String(payload?.toPlayerId || ''),
            Number(payload?.tileId),
            Number(payload?.price)
          ),
        ack
      );
    }
  );

  socket.on(
    'propose_buy_request',
    (payload: { toPlayerId?: string; tileId?: number; price?: number } | undefined, ack) => {
      withRoom(
        (room, pid) =>
          proposeBuyRequest(
            room,
            pid,
            String(payload?.toPlayerId || ''),
            Number(payload?.tileId),
            Number(payload?.price)
          ),
        ack
      );
    }
  );

  socket.on(
    'respond_trade',
    (payload: { offerId?: string; accept?: boolean } | undefined, ack) => {
      withRoom(
        (room, pid) => respondTradeOffer(room, pid, String(payload?.offerId || ''), Boolean(payload?.accept)),
        ack
      );
    }
  );

  socket.on(
    'banker_embezzle',
    (payload: { mode?: 'small' | 'large' | 'skim'; amount?: 50 | 100 } | undefined, ack) => {
      const arg = payload?.mode ?? (payload?.amount === 100 ? 'large' : 'small');
      withRoom((room, pid) => bankerEmbezzle(room, pid, arg), ack);
    }
  );

  socket.on('banker_cook_books', (ack) => {
    withRoom((room, pid) => bankerCookBooks(room, pid), ack);
  });

  socket.on('banker_refund_vault', (ack) => {
    withRoom((room, pid) => bankerRefundVault(room, pid), ack);
  });

  socket.on('banker_launder_stash', (payload: { amount?: number } | undefined, ack) => {
    withRoom((room, pid) => bankerLaunderStash(room, pid, Number(payload?.amount) || 50), ack);
  });

  socket.on('audit_banker', (ack) => {
    withRoom((room, pid) => auditBanker(room, pid), ack);
  });

  socket.on('send_chat', (payload: { text?: string } | undefined, ack) => {
    withRoom((room, pid) => sendPublicChat(room, pid, String(payload?.text || '')), ack);
  });

  socket.on(
    'send_whisper',
    (
      payload:
        | {
            toPlayerId?: string;
            text?: string;
            bribeAmount?: number;
            pactType?: PactType;
          }
        | undefined,
      ack
    ) => {
      withRoom(
        (room, pid) =>
          sendWhisper(
            room,
            pid,
            String(payload?.toPlayerId || ''),
            String(payload?.text || ''),
            Number(payload?.bribeAmount) || 0,
            payload?.pactType
          ),
        ack
      );
    }
  );

  socket.on('respond_pact', (payload: { pactId?: string; accept?: boolean } | undefined, ack) => {
    withRoom((room, pid) => respondPact(room, pid, String(payload?.pactId || ''), Boolean(payload?.accept)), ack);
  });

  socket.on(
    'request_loan',
    (payload: { lenderId?: string; amount?: number } | undefined, ack) => {
      withRoom((room, pid) => requestLoan(room, pid, String(payload?.lenderId || ''), Number(payload?.amount)), ack);
    }
  );

  socket.on(
    'respond_loan',
    (payload: { loanId?: string; accept?: boolean } | undefined, ack) => {
      withRoom((room, pid) => respondLoan(room, pid, String(payload?.loanId || ''), Boolean(payload?.accept)), ack);
    }
  );

  socket.on('sell_house', (payload: { tileId?: number } | undefined, ack) => {
    withRoom((room, pid) => sellHouse(room, pid, Number(payload?.tileId)), ack);
  });

  socket.on('sell_share_bank', (payload: { tileId?: number } | undefined, ack) => {
    withRoom((room, pid) => sellShareToBank(room, pid, Number(payload?.tileId)), ack);
  });

  socket.on('declare_bankruptcy', (ack) => {
    withRoom((room, pid) => declareBankruptcy(room, pid), ack);
  });

  socket.on('send_reaction', (payload: { reaction?: ReactionType } | undefined) => {
    try {
      if (!payload?.reaction) return;
      const binding = roomManager.getBinding(socket.id);
      if (!binding) return;
      const room = roomManager.getRoom(binding.roomCode);
      if (!room) return;
      const player = room.players.find((p) => p.id === binding.playerId);
      if (!player) return;

      const event: FloatingReactionEvent = {
        id: genId('react'),
        playerId: player.id,
        playerName: player.name,
        reaction: payload.reaction,
        timestamp: Date.now(),
      };
      io.to(room.roomCode).emit('floating_reaction', event);
    } catch (err) {
      console.error('[Reaction Error]', err);
    }
  });

  socket.on('disconnect', () => {
    try {
      roomManager.handleDisconnect(socket.id);
    } catch (err) {
      console.error('[Disconnect Error]', err);
    }
  });
});

process.on('uncaughtException', (err) => {
  console.error('[Uncaught Exception — Server Kept Alive]:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Unhandled Rejection — Server Kept Alive]:', reason);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Karanlik Masa] Server running on http://0.0.0.0:${PORT}`);
});
