import { io, Socket } from 'socket.io-client';

const SESSION_KEY = 'km_session_id';
const ROOM_KEY = 'km_room_code';
const NAME_KEY = 'km_player_name';
const AVATAR_KEY = 'km_player_avatar';

export function getOrCreateSessionId(): string {
  try {
    let existing = localStorage.getItem(SESSION_KEY);
    if (!existing) {
      existing = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
      localStorage.setItem(SESSION_KEY, existing);
    }
    return existing;
  } catch {
    return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }
}

export function getSavedRoomCode(): string | null {
  try {
    return localStorage.getItem(ROOM_KEY);
  } catch {
    return null;
  }
}

export function saveRoomCode(code: string | null): void {
  try {
    if (code) {
      localStorage.setItem(ROOM_KEY, code.toUpperCase());
    } else {
      localStorage.removeItem(ROOM_KEY);
    }
  } catch {
    // ignore
  }
}

export function getSavedProfile(): { name: string; avatar: string } {
  try {
    return {
      name: localStorage.getItem(NAME_KEY) || '',
      avatar: localStorage.getItem(AVATAR_KEY) || '🦊',
    };
  } catch {
    return { name: '', avatar: '🦊' };
  }
}

export function saveProfile(name: string, avatar: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
    localStorage.setItem(AVATAR_KEY, avatar);
  } catch {
    // ignore
  }
}

export function getRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room') || '';
    return code.trim().replace(/^#/, '').toUpperCase().slice(0, 12);
  } catch {
    return '';
  }
}

export function getBackendUrl(): string {
  if (typeof window === 'undefined') return 'http://localhost:3001';
  return window.location.origin;
}

let socketInstance: Socket | null = null;

/**
 * Mobile & cross-network resilient Socket.io client:
 * Starts with HTTP long-polling and upgrades seamlessly to WebSocket so
 * cellular networks, Wi-Fi handoffs, and HTTPS reverse tunnels never drop clients.
 */
export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io({
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      upgrade: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
      timeout: 20000,
    });
  }
  return socketInstance;
}
