import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import http from 'http';
import express from 'express';
import { Server } from 'socket.io';
import { io as ioClient, Socket } from 'socket.io-client';
import { RoomManager } from './roomManager.js';
import {
  buyTile,
  endTurn,
  joinRoom,
  rollDice,
  startGame,
} from './gameEngine.js';
import { RoomPublicState } from '../../shared/types.js';

describe('Multi-Device Socket.io Integration (PC Host + Mobile Phone)', () => {
  let httpServer: http.Server;
  let io: Server;
  let roomManager: RoomManager;
  let baseUrl = '';

  beforeAll(async () => {
    const app = express();
    httpServer = http.createServer(app);
    io = new Server(httpServer, {
      cors: { origin: '*' },
      transports: ['polling', 'websocket'],
    });
    roomManager = new RoomManager(io);

    io.on('connection', (socket) => {
      socket.on('create_room', (p, ack) => {
        const { room, playerId } = roomManager.createNewRoom(
          socket,
          p.sessionId,
          p.name,
          p.avatar,
          p.roomCode
        );
        roomManager.broadcastRoomState(room, 'pop');
        ack?.({ ok: true, roomCode: room.roomCode, playerId });
      });

      socket.on('join_room', (p, ack) => {
        const room = roomManager.getRoom(p.roomCode);
        if (!room) return ack?.({ ok: false, error: 'Not found' });
        const res = joinRoom(room, p.sessionId, p.name, p.avatar);
        if (!res.ok || !res.player) return ack?.({ ok: false, error: res.error });
        roomManager.bindSocket(socket, room.roomCode, res.player.id, p.sessionId);
        roomManager.broadcastRoomState(room, 'pop');
        ack?.({ ok: true, roomCode: room.roomCode, playerId: res.player.id });
      });

      socket.on('reconnect_session', (p, ack) => {
        const room = roomManager.getRoom(p.roomCode);
        if (!room) return ack?.({ ok: false, notFound: true });
        const pl = room.players.find((x) => x.sessionId === p.sessionId);
        if (!pl) return ack?.({ ok: false, notFound: true });
        pl.connected = true;
        roomManager.bindSocket(socket, room.roomCode, pl.id, p.sessionId);
        roomManager.broadcastRoomState(room);
        ack?.({ ok: true });
      });

      socket.on('start_game', (ack) => {
        const b = roomManager.getBinding(socket.id)!;
        const r = roomManager.getRoom(b.roomCode)!;
        const res = startGame(r, b.playerId, true);
        if (res.ok) roomManager.broadcastRoomState(r);
        ack?.(res);
      });

      socket.on('roll_dice', (ack) => {
        const b = roomManager.getBinding(socket.id)!;
        const r = roomManager.getRoom(b.roomCode)!;
        const res = rollDice(r, b.playerId, 3);
        if (res.ok) roomManager.broadcastRoomState(r, res.sound);
        ack?.(res);
      });

      socket.on('buy_tile', (p, ack) => {
        const b = roomManager.getBinding(socket.id)!;
        const r = roomManager.getRoom(b.roomCode)!;
        const res = buyTile(r, b.playerId, p.tileId, false);
        if (res.ok) roomManager.broadcastRoomState(r, res.sound);
        ack?.(res);
      });

      socket.on('end_turn', (ack) => {
        const b = roomManager.getBinding(socket.id)!;
        const r = roomManager.getRoom(b.roomCode)!;
        const res = endTurn(r, b.playerId);
        if (res.ok) roomManager.broadcastRoomState(r, res.sound);
        ack?.(res);
      });

      socket.on('disconnect', () => {
        roomManager.handleDisconnect(socket.id);
      });

      socket.on('leave_room', () => {
        roomManager.leaveSocket(socket);
      });
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    roomManager.stop();
    io.close();
    httpServer.close();
  });

  it('keeps Mobile client connected & synced when PC Host rolls dice, passes turn, and recovers after mobile disconnect', async () => {
    const pcStates: RoomPublicState[] = [];
    const phoneStates: RoomPublicState[] = [];

    const pc: Socket = ioClient(baseUrl, { transports: ['polling', 'websocket'] });
    const phone: Socket = ioClient(baseUrl, { transports: ['polling', 'websocket'] });

    pc.on('room_state', (s: RoomPublicState) => pcStates.push(s));
    phone.on('room_state', (s: RoomPublicState) => phoneStates.push(s));

    await Promise.all([
      new Promise<void>((r) => pc.on('connect', () => r())),
      new Promise<void>((r) => phone.on('connect', () => r())),
    ]);

    // 1. PC creates room
    const created = await new Promise<{ ok: boolean; roomCode: string }>((r) =>
      pc.emit('create_room', { sessionId: 'pc_sess', name: 'Mert', roomCode: 'KAVACIK' }, r)
    );
    expect(created.ok).toBe(true);

    // 2. Phone joins room
    const joined = await new Promise<{ ok: boolean; roomCode: string }>((r) =>
      phone.emit('join_room', { roomCode: 'KAVACIK', sessionId: 'phone_sess', name: 'Selin' }, r)
    );
    expect(joined.ok).toBe(true);

    // 3. PC starts game
    const started = await new Promise<{ ok: boolean }>((r) => pc.emit('start_game', r));
    expect(started.ok).toBe(true);

    // 4. PC rolls dice — Phone MUST stay connected & receive Mert's movement!
    const rolled = await new Promise<{ ok: boolean }>((r) => pc.emit('roll_dice', r));
    expect(rolled.ok).toBe(true);

    await new Promise((r) => setTimeout(r, 80));
    expect(phone.connected).toBe(true);
    const latestPhone = phoneStates[phoneStates.length - 1];
    expect(latestPhone.status).toBe('playing');
    expect(latestPhone.players[0].position).toBe(3); // Mert moved to Moda!
    expect(latestPhone.myPlayerId).toBe(latestPhone.players[1].id);
    // Phone should NOT see Banker's secret drawer
    expect(latestPhone.bankerSecret).toBeNull();

    // 5. PC ends turn -> Phone rolls dice & buys tile 3 (Moda)
    expect((await new Promise<{ ok: boolean }>((r) => pc.emit('end_turn', r))).ok).toBe(true);
    expect((await new Promise<{ ok: boolean }>((r) => phone.emit('roll_dice', r))).ok).toBe(true);
    expect(
      (await new Promise<{ ok: boolean }>((r) => phone.emit('buy_tile', { tileId: 3 }, r))).ok
    ).toBe(true);

    // 6. Simulate mobile screen lock disconnect + reconnect!
    phone.disconnect();
    await new Promise((r) => setTimeout(r, 60));
    phone.connect();
    await new Promise<void>((r) => phone.once('connect', () => r()));
    const recon = await new Promise<{ ok: boolean }>((r) =>
      phone.emit('reconnect_session', { roomCode: 'KAVACIK', sessionId: 'phone_sess' }, r)
    );
    expect(recon.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 60));
    const recovered = phoneStates[phoneStates.length - 1];
    expect(recovered.tiles[3].owners[0].playerId).toBe(recovered.myPlayerId);

    pc.disconnect();
    phone.disconnect();
  });

  it('keeps remaining players safely in lobby when a guest or host clicks Leave (Çık) and auto-promotes new Host', async () => {
    const hostStates: RoomPublicState[] = [];
    const p1States: RoomPublicState[] = [];
    const p2States: RoomPublicState[] = [];

    const hostSock: Socket = ioClient(baseUrl, { transports: ['polling', 'websocket'] });
    const p1Sock: Socket = ioClient(baseUrl, { transports: ['polling', 'websocket'] });
    const p2Sock: Socket = ioClient(baseUrl, { transports: ['polling', 'websocket'] });

    hostSock.on('room_state', (s: RoomPublicState) => hostStates.push(s));
    p1Sock.on('room_state', (s: RoomPublicState) => p1States.push(s));
    p2Sock.on('room_state', (s: RoomPublicState) => p2States.push(s));

    await Promise.all([
      new Promise<void>((r) => hostSock.on('connect', () => r())),
      new Promise<void>((r) => p1Sock.on('connect', () => r())),
      new Promise<void>((r) => p2Sock.on('connect', () => r())),
    ]);

    await new Promise((r) =>
      hostSock.emit('create_room', { sessionId: 'h_sess', name: 'Mert', roomCode: 'LOBITEST' }, r)
    );
    await new Promise((r) =>
      p1Sock.emit('join_room', { roomCode: 'LOBITEST', sessionId: 'p1_sess', name: 'Ece' }, r)
    );
    await new Promise((r) =>
      p2Sock.emit('join_room', { roomCode: 'LOBITEST', sessionId: 'p2_sess', name: 'Can' }, r)
    );

    // 1. Guest p2 clicks "Çık" -> host & p1 MUST stay in lobby with 2 players
    p2Sock.emit('leave_room');
    await new Promise((r) => setTimeout(r, 100));

    expect(hostSock.connected).toBe(true);
    expect(p1Sock.connected).toBe(true);
    const afterGuestLeave = p1States[p1States.length - 1];
    expect(afterGuestLeave.status).toBe('lobby');
    expect(afterGuestLeave.players.length).toBe(2);
    expect(afterGuestLeave.players.some((p) => p.name === 'Can')).toBe(false);

    // 2. Re-join Can, then HOST Mert clicks "Çık" -> Ece becomes Host, Ece & Can stay safely in lobby!
    await new Promise((r) =>
      p2Sock.emit('join_room', { roomCode: 'LOBITEST', sessionId: 'p2_sess', name: 'Can' }, r)
    );
    hostSock.emit('leave_room');
    await new Promise((r) => setTimeout(r, 100));

    expect(p1Sock.connected).toBe(true);
    expect(p2Sock.connected).toBe(true);
    const afterHostLeave = p1States[p1States.length - 1];
    expect(afterHostLeave.status).toBe('lobby');
    expect(afterHostLeave.players.length).toBe(2);
    const ece = afterHostLeave.players.find((p) => p.name === 'Ece')!;
    expect(ece.isHost).toBe(true);

    // 3. New host Ece starts the game cleanly!
    const startRes = await new Promise<{ ok: boolean }>((r) => p1Sock.emit('start_game', r));
    expect(startRes.ok).toBe(true);

    hostSock.disconnect();
    p1Sock.disconnect();
    p2Sock.disconnect();
  });
});
