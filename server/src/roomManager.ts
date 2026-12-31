import { Server, Socket } from 'socket.io';
import {
  checkRescueTimeout,
  createRoom,
  getPublicStateForPlayer,
  InternalRoomState,
  leaveRoom,
  runBotStep,
} from './gameEngine.js';

const ROOM_NAME_WORDS = [
  'KAVACIK',
  'MODA',
  'GALATA',
  'BEBEK',
  'PERA',
  'ETILER',
  'KARAKOY',
  'ORTAKOY',
  'LEVENT',
  'NISANTASI',
];

export interface SocketBinding {
  roomCode: string;
  playerId: string;
  sessionId: string;
}

export class RoomManager {
  private rooms = new Map<string, InternalRoomState>();
  private socketBindings = new Map<string, SocketBinding>();
  private tickInterval: NodeJS.Timeout | null = null;
  private botCooldowns = new Map<string, number>();

  constructor(private io: Server) {
    // Periodic loop for rescue timeouts and autonomous bot turns
    this.tickInterval = setInterval(() => this.tick(), 900);
  }

  public stop(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  public generateRoomCode(): string {
    for (const word of ROOM_NAME_WORDS) {
      if (!this.rooms.has(word)) return word;
    }
    const base = ROOM_NAME_WORDS[Math.floor(Math.random() * ROOM_NAME_WORDS.length)];
    const num = Math.floor(10 + Math.random() * 89);
    return `${base}${num}`;
  }

  public createNewRoom(
    socket: Socket,
    sessionId: string,
    playerName: string,
    avatar?: string,
    preferredCode?: string
  ): { room: InternalRoomState; playerId: string } {
    let code = preferredCode
      ? preferredCode
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 12)
      : '';
    if (!code || this.rooms.has(code)) {
      code = this.generateRoomCode();
    }

    const { room, host } = createRoom(code, sessionId, playerName, avatar);
    this.rooms.set(code, room);
    this.bindSocket(socket, code, host.id, sessionId);
    return { room, playerId: host.id };
  }

  public getRoom(code: string): InternalRoomState | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  public bindSocket(
    socket: Socket,
    roomCode: string,
    playerId: string,
    sessionId: string
  ): void {
    const prev = this.socketBindings.get(socket.id);
    if (prev && prev.roomCode !== roomCode) {
      socket.leave(prev.roomCode);
    }
    // Remove any stale disconnected socket bindings for this exact session in this room
    for (const [oldSocketId, b] of this.socketBindings.entries()) {
      if (oldSocketId !== socket.id && b.roomCode === roomCode && b.sessionId === sessionId) {
        const oldSock = this.io.sockets.sockets.get(oldSocketId);
        if (!oldSock || !oldSock.connected) {
          this.socketBindings.delete(oldSocketId);
        }
      }
    }
    this.socketBindings.set(socket.id, { roomCode, playerId, sessionId });
    socket.join(roomCode);
  }

  public getBinding(socketId: string): SocketBinding | undefined {
    return this.socketBindings.get(socketId);
  }

  public handleDisconnect(socketId: string): void {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return;
    this.socketBindings.delete(socketId);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === binding.playerId);
    if (player) {
      // Only mark disconnected if no other socket holds same playerId
      const stillConnected = Array.from(this.socketBindings.values()).some(
        (b) => b.roomCode === binding.roomCode && b.playerId === binding.playerId
      );
      if (!stillConnected) {
        player.connected = false;
        this.broadcastRoomState(room);
      }
    }
  }

  public leaveSocket(socket: Socket): void {
    const binding = this.socketBindings.get(socket.id);
    if (!binding) return;
    socket.leave(binding.roomCode);
    this.socketBindings.delete(socket.id);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;

    // Only remove player if they have no other active sockets in this room
    const hasOtherSocket = Array.from(this.socketBindings.values()).some(
      (b) => b.roomCode === binding.roomCode && b.playerId === binding.playerId
    );
    if (hasOtherSocket) return;

    const res = leaveRoom(room, binding.playerId);
    if (res.roomEmpty) {
      this.rooms.delete(room.roomCode);
      this.botCooldowns.delete(room.roomCode);
    } else if (res.ok) {
      this.broadcastRoomState(room, res.sound);
    }
  }

  public broadcastRoomState(
    room: InternalRoomState,
    sound?: 'dice' | 'cash' | 'banker' | 'alarm' | 'card' | 'pop'
  ): void {
    for (const [socketId, binding] of this.socketBindings.entries()) {
      if (binding.roomCode !== room.roomCode) continue;
      const sock = this.io.sockets.sockets.get(socketId);
      if (!sock) continue;
      const state = getPublicStateForPlayer(room, binding.playerId);
      sock.emit('room_state', state);
      if (sound) {
        sock.emit('play_sound', sound);
      }
    }
  }

  private tick(): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      try {
        if (room.status !== 'playing') continue;

        // Check emergency rescue 30s timeout
        if (checkRescueTimeout(room, now)) {
          this.broadcastRoomState(room, 'alarm');
          continue;
        }

        // Pace bot actions calmly (~1.85s between steps) so humans can easily follow every move
        const lastBotAt = this.botCooldowns.get(room.roomCode) || 0;
        if (now - lastBotAt >= 1850) {
          const changed = runBotStep(room);
          if (changed) {
            this.botCooldowns.set(room.roomCode, now);
            this.broadcastRoomState(room);
          }
        }
      } catch (err) {
        console.error(`[RoomManager] Tick error in room ${room.roomCode}:`, err);
      }
    }
  }
}
