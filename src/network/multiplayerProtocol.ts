/**
 * Future Server-Authoritative Multiplayer Laser Tag Architecture
 * -----------------------------------------------------------------
 * Defines the room state, WebXR spatial anchor handshake, and WebSocket
 * event protocol for head-to-head AR Laser Tag Party matches.
 *
 * All hits, health deductions, and scores must be validated server-side
 * over WebSockets so players cannot spoof hits locally.
 */

export type LaserTagTeam = 'cyan' | 'crimson' | 'free-for-all';

export interface SpatialVec3 {
  x: number;
  y: number;
  z: number;
}

export interface SpatialQuat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface LaserTagPlayer {
  playerId: string;
  callsign: string;
  team: LaserTagTeam;
  health: number;
  maxHealth: number;
  ammo: number;
  score: number;
  eliminations: number;
  /** Shared room-space pose relative to host WebXR Cloud Anchor */
  position: SpatialVec3;
  orientation: SpatialQuat;
  isAlive: boolean;
  lastUpdatedMs: number;
}

export interface LaserTagRoomState {
  roomCode: string;
  hostPlayerId: string;
  mode: 'team-tag' | 'free-for-all';
  roundTimeRemainingSec: number;
  /** Optional WebXR shared anchor ID for colocalized AR battles */
  sharedAnchorId: string | null;
  players: Record<string, LaserTagPlayer>;
  status: 'lobby' | 'active' | 'finished';
}

export type ClientToServerMessage =
  | {
      type: 'room:join';
      roomCode: string;
      callsign: string;
      team: LaserTagTeam;
    }
  | {
      type: 'player:pose';
      position: SpatialVec3;
      orientation: SpatialQuat;
      timestampMs: number;
    }
  | {
      type: 'weapon:fire';
      origin: SpatialVec3;
      direction: SpatialVec3;
      claimedTargetPlayerId?: string;
      timestampMs: number;
    }
  | {
      type: 'weapon:reload';
      timestampMs: number;
    }
  | {
      type: 'anchor:publish';
      sharedAnchorId: string;
    };

export type ServerToClientMessage =
  | {
      type: 'room:snapshot';
      state: LaserTagRoomState;
    }
  | {
      type: 'player:joined';
      player: LaserTagPlayer;
    }
  | {
      type: 'player:left';
      playerId: string;
    }
  | {
      type: 'player:poseDelta';
      playerId: string;
      position: SpatialVec3;
      orientation: SpatialQuat;
    }
  | {
      type: 'combat:laserFired';
      shooterId: string;
      origin: SpatialVec3;
      endPoint: SpatialVec3;
    }
  | {
      type: 'combat:hitConfirmed';
      shooterId: string;
      targetId: string;
      damage: number;
      targetHealthRemaining: number;
      eliminated: boolean;
    };

export interface MultiplayerClientTransport {
  connect(serverUrl: string, roomCode: string): Promise<void>;
  disconnect(): void;
  send(msg: ClientToServerMessage): void;
  onMessage(handler: (msg: ServerToClientMessage) => void): () => void;
}

export function generateLaserTagRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}
