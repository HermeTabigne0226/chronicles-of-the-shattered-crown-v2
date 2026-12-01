import type {
  ActInfo,
  DungeonEnemyKind,
  DungeonEnemySpawn,
  DungeonFloorData,
  DungeonPropSpawn,
  DungeonRoom,
} from "../types";

export const MAP_W = 36;
export const MAP_H = 24;
export const TILE_SIZE = 32;

export const TILE = {
  WALL: 0,
  FLOOR: 1,
  STAIRS: 2,
} as const;

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function getActInfo(floor: number): ActInfo {
  const isBossFloor = floor % 4 === 0;
  if (floor <= 4) {
    return { id: 1, name: "Act I: The Goblin Catacombs", floorTileIdx: 0, isBossFloor };
  }
  if (floor <= 8) {
    return { id: 2, name: "Act II: The Sunken Foundry", floorTileIdx: 1, isBossFloor };
  }
  if (floor <= 12) {
    return { id: 3, name: "Act III: The Abyssal Sanctum", floorTileIdx: 3, isBossFloor };
  }
  const endlessDepth = floor - 12;
  const tileCycle = [0, 1, 3];
  return {
    id: 4 + Math.floor((endlessDepth - 1) / 4),
    name: `Endless Abyss — Depth ${endlessDepth}`,
    floorTileIdx: tileCycle[Math.floor((endlessDepth - 1) / 4) % tileCycle.length],
    isBossFloor,
  };
}

function createGrid(fill: number): number[][] {
  return Array.from({ length: MAP_H }, () => Array<number>(MAP_W).fill(fill));
}

function createBoolGrid(): boolean[][] {
  return Array.from({ length: MAP_H }, () => Array<boolean>(MAP_W).fill(false));
}

function carveRoom(grid: number[][], room: DungeonRoom): void {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      grid[y][x] = TILE.FLOOR;
    }
  }
}

function carveCorridor(grid: number[][], ax: number, ay: number, bx: number, by: number): void {
  let x = ax;
  let y = ay;
  const xStep = bx >= ax ? 1 : -1;
  const yStep = by >= ay ? 1 : -1;

  while (x !== bx) {
    grid[y][x] = TILE.FLOOR;
    if (y + 1 < MAP_H - 1) grid[y + 1][x] = TILE.FLOOR;
    x += xStep;
  }
  while (y !== by) {
    grid[y][x] = TILE.FLOOR;
    if (x + 1 < MAP_W - 1) grid[y][x + 1] = TILE.FLOOR;
    y += yStep;
  }
  grid[by][bx] = TILE.FLOOR;
}

function pickRandomFloorInRoom(room: DungeonRoom, occupied: Set<string>): { tx: number; ty: number } | null {
  for (let attempt = 0; attempt < 18; attempt++) {
    const tx = randInt(room.x + 1, room.x + room.w - 2);
    const ty = randInt(room.y + 1, room.y + room.h - 2);
    const key = `${tx},${ty}`;
    if (!occupied.has(key)) {
      occupied.add(key);
      return { tx, ty };
    }
  }
  return null;
}

export function generateDungeonFloor(floor: number): DungeonFloorData {
  const act = getActInfo(floor);
  const grid = createGrid(TILE.WALL);
  const explored = createBoolGrid();
  const visible = createBoolGrid();
  const rooms: DungeonRoom[] = [];

  const targetRooms = act.isBossFloor ? 6 : 7;
  for (let attempt = 0; attempt < 90 && rooms.length < targetRooms; attempt++) {
    const w = randInt(5, 8);
    const h = randInt(4, 7);
    const x = randInt(2, MAP_W - w - 2);
    const y = randInt(2, MAP_H - h - 2);

    const overlaps = rooms.some(
      (r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y
    );
    if (overlaps) continue;

    const room: DungeonRoom = {
      id: rooms.length,
      x,
      y,
      w,
      h,
      cx: Math.floor(x + w / 2),
      cy: Math.floor(y + h / 2),
    };
    carveRoom(grid, room);
    if (rooms.length > 0) {
      const prev = rooms[rooms.length - 1];
      carveCorridor(grid, prev.cx, prev.cy, room.cx, room.cy);
    }
    rooms.push(room);
  }

  // Fallback room if RNG placed fewer than 2 rooms
  if (rooms.length < 2) {
    const fallbackA: DungeonRoom = { id: 0, x: 3, y: 4, w: 7, h: 6, cx: 6, cy: 7 };
    const fallbackB: DungeonRoom = { id: 1, x: 24, y: 12, w: 8, h: 7, cx: 28, cy: 15 };
    carveRoom(grid, fallbackA);
    carveRoom(grid, fallbackB);
    carveCorridor(grid, fallbackA.cx, fallbackA.cy, fallbackB.cx, fallbackB.cy);
    rooms.push(fallbackA, fallbackB);
  }

  const startRoom = rooms[0];
  // Pick room furthest from startRoom for stairs / boss
  let endRoom = rooms[rooms.length - 1];
  let bestDist = -1;
  for (let i = 1; i < rooms.length; i++) {
    const d = Math.hypot(rooms[i].cx - startRoom.cx, rooms[i].cy - startRoom.cy);
    if (d > bestDist) {
      bestDist = d;
      endRoom = rooms[i];
    }
  }

  const playerStart = { tx: startRoom.cx, ty: startRoom.cy };
  const stairsPos = { tx: endRoom.cx, ty: endRoom.cy };
  grid[stairsPos.ty][stairsPos.tx] = TILE.STAIRS;

  const occupied = new Set<string>([
    `${playerStart.tx},${playerStart.ty}`,
    `${stairsPos.tx},${stairsPos.ty}`,
  ]);

  const props: DungeonPropSpawn[] = [];
  const enemies: DungeonEnemySpawn[] = [];

  // Torches in rooms
  for (const r of rooms) {
    const corner = { tx: r.x, ty: r.y };
    if (!occupied.has(`${corner.tx},${corner.ty}`)) {
      occupied.add(`${corner.tx},${corner.ty}`);
      props.push({ kind: "torch", tx: corner.tx, ty: corner.ty });
    }
  }

  // Chests in 1-2 middle rooms
  let chestsPlaced = 0;
  for (let i = 1; i < rooms.length && chestsPlaced < 2; i++) {
    if (rooms[i].id === endRoom.id && rooms.length > 2) continue;
    const spot = pickRandomFloorInRoom(rooms[i], occupied);
    if (spot) {
      props.push({ kind: "chest", tx: spot.tx, ty: spot.ty });
      chestsPlaced++;
    }
  }

  // Shrine in a side room
  for (let i = 1; i < rooms.length; i++) {
    if (rooms[i].id === endRoom.id && rooms.length > 2) continue;
    const spot = pickRandomFloorInRoom(rooms[i], occupied);
    if (spot) {
      props.push({ kind: "shrine", tx: spot.tx, ty: spot.ty });
      break;
    }
  }

  // Merchant on floor 1 and every 2nd floor
  if (floor === 1 || floor % 2 === 0) {
    const merchantRoom = rooms.length > 2 ? rooms[Math.min(2, rooms.length - 1)] : startRoom;
    const spot = pickRandomFloorInRoom(merchantRoom, occupied);
    if (spot) {
      props.push({ kind: "merchant", tx: spot.tx, ty: spot.ty });
    }
  }

  // Decorative barrels
  for (let i = 1; i < rooms.length; i++) {
    if (Math.random() < 0.7) {
      const spot = pickRandomFloorInRoom(rooms[i], occupied);
      if (spot) props.push({ kind: "barrel", tx: spot.tx, ty: spot.ty });
    }
  }

  // Enemy pool scaled by floor
  const pool: DungeonEnemyKind[] =
    floor <= 1
      ? ["slime", "bat", "goblin"]
      : floor <= 3
        ? ["slime", "bat", "goblin", "skeleton"]
        : ["bat", "goblin", "skeleton"];

  for (let i = 1; i < rooms.length; i++) {
    const r = rooms[i];
    if (act.isBossFloor && r.id === endRoom.id) {
      const bossSpot = pickRandomFloorInRoom(r, occupied) ?? { tx: r.cx, ty: r.cy - 1 };
      enemies.push({ kind: "goblin_king", tx: bossSpot.tx, ty: bossSpot.ty, isBoss: true });
      continue;
    }

    const count = randInt(2, 3 + Math.min(2, Math.floor(floor / 3)));
    for (let k = 0; k < count; k++) {
      const spot = pickRandomFloorInRoom(r, occupied);
      if (!spot) continue;
      const kind = pool[Math.floor(Math.random() * pool.length)];
      enemies.push({ kind, tx: spot.tx, ty: spot.ty, isBoss: false });
    }
  }

  return {
    floor,
    act,
    grid,
    explored,
    visible,
    rooms,
    playerStart,
    stairsPos,
    props,
    enemies,
  };
}

export function computeFOV(
  grid: number[][],
  explored: boolean[][],
  visible: boolean[][],
  px: number,
  py: number,
  radius = 7
): void {
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      visible[y][x] = false;
    }
  }

  const steps = 120;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let rx = px + 0.5;
    let ry = py + 0.5;

    for (let d = 0; d <= radius; d += 0.35) {
      const tx = Math.floor(rx);
      const ty = Math.floor(ry);
      if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) break;
      visible[ty][tx] = true;
      explored[ty][tx] = true;
      if (grid[ty][tx] === TILE.WALL) break;
      rx += dx * 0.35;
      ry += dy * 0.35;
    }
  }
}
