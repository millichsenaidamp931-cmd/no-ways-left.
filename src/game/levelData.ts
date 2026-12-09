import { MAP_THEMES, MAP_THEME_LIST } from './themes';
import type {
  Barricade,
  HelipadLayout,
  MapThemeId,
  PowerBreaker,
  ProceduralMapData,
  SupplyItem,
  ThemePropPlacement,
  Trap,
} from './types';

export const CELL_SIZE = 3.0;
export const WALL_HEIGHT = 5.4;
export const GRID_ROWS = 21;
export const GRID_COLS = 21;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gridToWorld(
  col: number,
  row: number,
  cols = GRID_COLS,
  rows = GRID_ROWS,
): { x: number; z: number } {
  const halfCols = (cols - 1) / 2;
  const halfRows = (rows - 1) / 2;
  return {
    x: (col - halfCols) * CELL_SIZE,
    z: (row - halfRows) * CELL_SIZE,
  };
}

export function worldToGrid(
  x: number,
  z: number,
  cols = GRID_COLS,
  rows = GRID_ROWS,
): { col: number; row: number } {
  const halfCols = (cols - 1) / 2;
  const halfRows = (rows - 1) / 2;
  return {
    col: Math.round(x / CELL_SIZE + halfCols),
    row: Math.round(z / CELL_SIZE + halfRows),
  };
}

export function isWallCellInGrid(grid: readonly string[], col: number, row: number): boolean {
  if (row < 0 || row >= grid.length || col < 0 || col >= grid[0].length) return true;
  return grid[row][col] === '#';
}

export function pickThemeForSeed(seed: number, choice: MapThemeId | 'random'): MapThemeId {
  if (choice !== 'random') return choice;
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const idx = Math.floor(rng() * MAP_THEME_LIST.length);
  return MAP_THEME_LIST[idx].id;
}

/**
 * Generates a brand-new seeded 21x21 multi-corridor 3D facility connected on its North side
 * to a locked Heavy Blast Gate leading out onto an outdoor/rooftop Extraction Runway & Helipad Zone.
 */
export function generateProceduralMap(
  seed: number,
  themeChoice: MapThemeId | 'random' = 'random',
  stage = 1,
): ProceduralMapData {
  const rng = mulberry32((seed || 1337) + stage * 31337);
  const themeId = pickThemeForSeed(seed, themeChoice);
  const theme = MAP_THEMES[themeId];

  const cells: string[][] = Array.from({ length: GRID_ROWS }, (_, r) =>
    Array.from({ length: GRID_COLS }, (_, c) =>
      r === 0 || r === GRID_ROWS - 1 || c === 0 || c === GRID_COLS - 1 ? '#' : '.',
    ),
  );

  // Carve North Extraction Blast Gate opening at row 0 (cols 9..11) leading out to the Runway & Helipad!
  cells[0][9] = '.';
  cells[0][10] = '.';
  cells[0][11] = '.';

  const carveBlock = (c0: number, r0: number, w: number, h: number, ch: '#' | '.') => {
    for (let r = r0; r < r0 + h; r++) {
      for (let c = c0; c < c0 + w; c++) {
        if (r > 0 && r < GRID_ROWS - 1 && c > 0 && c < GRID_COLS - 1) {
          cells[r][c] = ch;
        }
      }
    }
  };

  const variant = Math.floor(rng() * 4);

  // North extraction framing walls
  carveBlock(3, 3, 4, 2, '#');
  carveBlock(14, 3, 4, 2, '#');
  if (variant % 2 === 0) {
    carveBlock(8, 1, 1, 2, '#');
    carveBlock(12, 1, 1, 2, '#');
  } else {
    carveBlock(7, 1, 1, 2, '#');
    carveBlock(13, 1, 1, 2, '#');
  }

  // South spawn framing walls
  carveBlock(3, 16, 4, 2, '#');
  carveBlock(14, 16, 4, 2, '#');

  // Mid-North & Mid-South procedural structural blocks
  const midNorthShift = rng() > 0.5 ? 1 : 0;
  const midSouthShift = rng() > 0.5 ? 1 : 0;

  carveBlock(3 + midNorthShift, 7, 3, 2, '#');
  carveBlock(15 - midNorthShift, 7, 3, 2, '#');
  carveBlock(8, 7, 1, 2, '#');
  carveBlock(12, 7, 1, 2, '#');

  carveBlock(3 + midSouthShift, 12, 3, 2, '#');
  carveBlock(15 - midSouthShift, 12, 3, 2, '#');
  carveBlock(8, 12, 1, 2, '#');
  carveBlock(12, 12, 1, 2, '#');

  // Optional procedural cover islands
  const optionalBlocks: Array<[number, number, number, number]> = [
    [4, 9, 2, 2],
    [15, 9, 2, 2],
    [5, 18, 2, 1],
    [14, 18, 2, 1],
    [5, 5, 2, 1],
    [14, 5, 2, 1],
  ];
  for (const [bx, by, bw, bh] of optionalBlocks) {
    if (rng() > 0.42) {
      carveBlock(bx, by, bw, bh, '#');
    }
  }

  // Keep Grand Spine (cols 9-11 from row 0..18) and South Spawn Staging Bay strictly unobstructed
  carveBlock(9, 1, 3, 18, '.');
  carveBlock(8, 16, 5, 3, '.');

  const grid = cells.map((row) => row.join(''));

  const playerSpawn = { ...gridToWorld(10, 17), yaw: 0 };

  // Extraction Runway & Outdoor Helipad Layout extending north from row 0 (z = -30) to z = -58
  const gatePos = gridToWorld(10, 0.5);
  const helipad: HelipadLayout = {
    gateX: gatePos.x,
    gateZ: gatePos.z, // -28.5
    runwayStartZ: gatePos.z - 2.0, // -30.5
    crushDoorZ: gatePos.z - 15.5, // -44.0 (Massive Automated Containment Blast Door / Gantry)
    helipadX: gatePos.x,
    helipadZ: gatePos.z - 26.5, // -55.0 (Rescue Helicopter Pad)
    helipadRadius: 5.5,
    runwayHalfWidth: 4.8,
  };

  const pickOpenCell = (
    minC: number,
    maxC: number,
    minR: number,
    maxR: number,
    used: Set<string>,
    fallbackC: number,
    fallbackR: number,
  ): { col: number; row: number } => {
    const candidates: Array<{ col: number; row: number }> = [];
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (isWallCellInGrid(grid, c, r)) continue;
        if (Math.hypot(c - 10, r - 17) < 2.2) continue;
        const key = `${c},${r}`;
        if (used.has(key)) continue;
        candidates.push({ col: c, row: r });
      }
    }
    if (candidates.length === 0) return { col: fallbackC, row: fallbackR };
    const picked = candidates[Math.floor(rng() * candidates.length)];
    used.add(`${picked.col},${picked.row}`);
    return picked;
  };

  const usedCells = new Set<string>(['10,17', '10,16', '10,2', '10,1', '10,0']);

  // 7 Diverse Monster Spawn Points across North, West, East, and Central sectors (for 3 to 6+ multi-monster swarms!)
  const monsterSpawnZones: Array<[number, number, number, number]> = [
    [9, 11, 3, 5],   // Stalker / North Artery
    [1, 3, 4, 7],    // Juggernaut / NW Wing
    [17, 19, 4, 7],  // Phantom / NE Wing
    [1, 3, 10, 12],  // Weaver / Mid-West
    [17, 19, 10, 12],// Banshee / Mid-East
    [8, 12, 8, 10],  // Mimic / Central Atrium
    [5, 15, 2, 3],   // Extra Stage 5+ Pursuer
  ];
  const monsterSpawns = monsterSpawnZones.map(([c0, c1, r0, r1]) => {
    const cell = pickOpenCell(c0, c1, r0, r1, usedCells, c0, r0);
    return gridToWorld(cell.col, cell.row);
  });

  // 3 Randomized Energy Nodes (4 on Stage 3+ for escalating roguelike tension)
  const westNodeCell = pickOpenCell(1, 3, 7, 13, usedCells, 2, 10);
  const eastNodeCell = pickOpenCell(17, 19, 7, 13, usedCells, 18, 10);
  const midNodeCell = pickOpenCell(9, 11, 8, 11, usedCells, 10, 9);

  const breakerDefs = [
    { id: 'brk_west', label: 'West Energy Node A', cell: westNodeCell, yaw: Math.PI / 2 },
    { id: 'brk_east', label: 'East Energy Node B', cell: eastNodeCell, yaw: -Math.PI / 2 },
    { id: 'brk_core', label: 'Core Energy Node C', cell: midNodeCell, yaw: 0 },
  ];
  if (stage >= 3) {
    const northNodeCell = pickOpenCell(4, 16, 2, 3, usedCells, 6, 2);
    breakerDefs.push({
      id: 'brk_north',
      label: 'North Energy Node D',
      cell: northNodeCell,
      yaw: 0,
    });
  }

  const breakers: PowerBreaker[] = breakerDefs.map((d) => {
    const pos = gridToWorld(d.cell.col, d.cell.row);
    return {
      id: d.id,
      label: d.label,
      x: pos.x,
      z: pos.z,
      facingYaw: d.yaw,
      activated: false,
      progress: 0,
    };
  });

  // 6 Interactive Barricades in corridor doorways
  const barDefs: Array<{
    id: string;
    kind: Barricade['kind'];
    col: number;
    row: number;
    orientation: 'ns' | 'ew';
    width: number;
    maxHp: number;
  }> = [
    { id: 'bar_south_gate', kind: 'blast_door', col: 10, row: 14.8, orientation: 'ew', width: 5.4, maxHp: 120 },
    { id: 'bar_west_rack', kind: 'crate_rack', col: 1.5, row: 12.5, orientation: 'ew', width: 5.0, maxHp: 95 },
    { id: 'bar_east_rack', kind: 'crate_rack', col: 18.5, row: 12.5, orientation: 'ew', width: 5.0, maxHp: 95 },
    { id: 'bar_mid_west', kind: 'blast_door', col: 7.5, row: 10, orientation: 'ns', width: 5.4, maxHp: 120 },
    { id: 'bar_mid_east', kind: 'blast_door', col: 12.5, row: 10, orientation: 'ns', width: 5.4, maxHp: 120 },
    { id: 'bar_north_gate', kind: 'blast_door', col: 10, row: 4.5, orientation: 'ew', width: 5.4, maxHp: 130 },
  ];
  const barricades: Barricade[] = barDefs.map((d) => {
    const pos = gridToWorld(d.col, d.row);
    return {
      id: d.id,
      kind: d.kind,
      x: pos.x,
      z: pos.z,
      orientation: d.orientation,
      width: d.width,
      state: 'open',
      progress: 0,
      hp: d.maxHp,
      maxHp: d.maxHp,
    };
  });

  // 7 Procedurally Placed Traps
  const trapKinds: Trap['kind'][] = [
    'bear_trap',
    'laser_spike',
    'snare_wire',
    'stasis_mine',
    'laser_spike',
    'snare_wire',
    'bear_trap',
  ];
  const trapZones: Array<[number, number, number, number]> = [
    [9, 9, 13, 14],
    [13, 16, 14, 15],
    [4, 7, 9, 11],
    [13, 16, 9, 11],
    [9, 11, 6, 7],
    [3, 7, 5, 6],
    [13, 17, 5, 6],
  ];
  const traps: Trap[] = trapKinds.map((kind, i) => {
    const [c0, c1, r0, r1] = trapZones[i];
    const cell = pickOpenCell(c0, c1, r0, r1, usedCells, c0, r0);
    const pos = gridToWorld(cell.col, cell.row);
    return {
      id: `trap_${i + 1}`,
      kind,
      x: pos.x,
      z: pos.z,
      radius: kind === 'bear_trap' || kind === 'stasis_mine' ? 1.05 : 1.15,
      armed: true,
      triggered: false,
      rearmTimer: 0,
    };
  });

  // Lootable Weapons (Player starts EMPTY-HANDED!) + Scarce Tactical Supplies
  // First 2 pickups sit right near the opening staging corridor so scavenging feels immediate & rewarding.
  const supplyDefs: Array<{ kind: SupplyItem['kind']; zone: [number, number, number, number] }> = [
    { kind: 'weapon_stun_pistol', zone: [11, 11, 15, 16] },
    { kind: 'weapon_combat_blade', zone: [9, 9, 15, 16] },
    { kind: 'weapon_pulse_shotgun', zone: [9, 11, 11, 12] },
    { kind: 'weapon_arc_smg', zone: [1, 3, 13, 15] },
    { kind: 'weapon_cryo_rifle', zone: [17, 19, 13, 15] },
    { kind: 'weapon_plasma_katana', zone: [9, 11, 6, 7] },
    { kind: 'battery', zone: [8, 9, 16, 16] },
    { kind: 'adrenaline', zone: [12, 13, 15, 16] },
    { kind: 'medkit', zone: [1, 3, 8, 11] },
    { kind: 'ammo_crate', zone: [1, 3, 3, 6] },
    { kind: 'battery', zone: [17, 19, 8, 11] },
    { kind: 'ammo_crate', zone: [17, 19, 3, 6] },
    { kind: 'medkit', zone: [5, 8, 2, 3] },
    { kind: 'adrenaline', zone: [12, 16, 2, 3] },
    { kind: 'medkit', zone: [9, 11, 18, 19] },
  ];

  const supplies: SupplyItem[] = supplyDefs.map((def, i) => {
    const [c0, c1, r0, r1] = def.zone;
    const cell = pickOpenCell(c0, c1, r0, r1, usedCells, c0, r0);
    const pos = gridToWorld(cell.col, cell.row);
    return {
      id: `sup_${i + 1}`,
      kind: def.kind,
      x: pos.x,
      z: pos.z,
      collected: false,
    };
  });

  // Theme-Specific 3D Architectural Props
  const props: ThemePropPlacement[] = [];
  const propCandidates: Array<[number, number, number]> = [
    [7.6, 16.5, 0],
    [12.4, 16.5, Math.PI],
    [7.5, 13.4, 0],
    [12.5, 13.4, Math.PI],
    [7.5, 8.6, 0],
    [12.5, 8.6, Math.PI],
    [3.5, 6.2, Math.PI / 2],
    [16.5, 6.2, -Math.PI / 2],
    [3.5, 14.8, Math.PI / 2],
    [16.5, 14.8, -Math.PI / 2],
    [6.4, 4.3, 0],
    [13.6, 4.3, Math.PI],
  ];
  propCandidates.forEach(([c, r, rotY], idx) => {
    if (!isWallCellInGrid(grid, Math.round(c), Math.round(r))) {
      const p = gridToWorld(c, r);
      props.push({
        id: `prop_${idx}`,
        x: p.x,
        z: p.z,
        rotY,
        style: theme.propStyle,
      });
    }
  });

  const lightSpawns: ProceduralMapData['lightSpawns'] = [
    { ...gridToWorld(10, 16), kind: 'secondary' },
    { ...gridToWorld(10, 10), kind: 'primary' },
    { ...gridToWorld(2, 10), kind: 'secondary' },
    { ...gridToWorld(18, 10), kind: 'primary' },
    { ...gridToWorld(10, 5), kind: 'hazard' },
  ];

  return {
    seed,
    stage,
    themeId,
    grid,
    rows: GRID_ROWS,
    cols: GRID_COLS,
    playerSpawn,
    monsterSpawns,
    helipad,
    barricades,
    traps,
    supplies,
    breakers,
    props,
    lightSpawns,
  };
}

/**
 * Circle-vs-grid-walls, locked North Extraction Gate, Outdoor Extraction Runway guardrails,
 * and active closed barricades collision resolver.
 */
export function resolveWorldCollision(
  grid: readonly string[],
  x: number,
  z: number,
  radius: number,
  barricades: readonly Barricade[],
  blockOnBarricades: boolean,
  extractionUnlocked = false,
  helipad?: HelipadLayout,
): { x: number; z: number; hitBarricadeId: string | null } {
  let rx = x;
  let rz = z;
  let hitBarricadeId: string | null = null;

  const gateZ = helipad ? helipad.gateZ : -28.5;

  // If Extraction Gate is locked, keep entities strictly south of the heavy Blast Gate
  if (!extractionUnlocked && rz < gateZ + 1.1 + radius) {
    rz = gateZ + 1.1 + radius;
  }

  // Outdoor Extraction Runway & Helipad Zone (z < gateZ + 0.5)
  if (extractionUnlocked && rz < gateZ + 0.5) {
    const halfW = helipad ? helipad.runwayHalfWidth : 4.8;
    const minZ = helipad ? helipad.helipadZ - 4.5 : -59.5;
    // Widen bounds once on the circular helipad platform
    const activeHalfW = helipad && rz < helipad.helipadZ + 6.5 ? 7.5 : halfW;
    rx = Math.max(-activeHalfW + radius, Math.min(activeHalfW - radius, rx));
    rz = Math.max(minZ + radius, rz);
    return { x: rx, z: rz, hitBarricadeId: null };
  }

  const { col: baseCol, row: baseRow } = worldToGrid(rx, rz);
  const halfCell = CELL_SIZE * 0.5;

  for (let r = baseRow - 1; r <= baseRow + 1; r++) {
    for (let c = baseCol - 1; c <= baseCol + 1; c++) {
      // Allow passage through row 0 open gate cells when unlocked
      if (extractionUnlocked && r < 0 && c >= 9 && c <= 11) continue;
      if (!isWallCellInGrid(grid, c, r)) continue;
      const center = gridToWorld(c, r);
      const minX = center.x - halfCell;
      const maxX = center.x + halfCell;
      const minZ = center.z - halfCell;
      const maxZ = center.z + halfCell;

      const closestX = Math.max(minX, Math.min(rx, maxX));
      const closestZ = Math.max(minZ, Math.min(rz, maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(rx - minX);
          const penRight = Math.abs(maxX - rx);
          const penTop = Math.abs(rz - minZ);
          const penBottom = Math.abs(maxZ - rz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) rx = minX - radius;
          else if (minPen === penRight) rx = maxX + radius;
          else if (minPen === penTop) rz = minZ - radius;
          else rz = maxZ + radius;
        }
      }
    }
  }

  if (blockOnBarricades) {
    for (let i = 0; i < barricades.length; i++) {
      const b = barricades[i];
      if (b.state !== 'closed' && b.state !== 'closing') continue;
      const halfW = b.orientation === 'ew' ? b.width * 0.5 : 0.45;
      const halfD = b.orientation === 'ew' ? 0.45 : b.width * 0.5;
      const minX = b.x - halfW;
      const maxX = b.x + halfW;
      const minZ = b.z - halfD;
      const maxZ = b.z + halfD;

      const closestX = Math.max(minX, Math.min(rx, maxX));
      const closestZ = Math.max(minZ, Math.min(rz, maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        hitBarricadeId = b.id;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else if (b.orientation === 'ew') {
          rz = rz < b.z ? minZ - radius : maxZ + radius;
        } else {
          rx = rx < b.x ? minX - radius : maxX + radius;
        }
      }
    }
  }

  return { x: rx, z: rz, hitBarricadeId };
}

export function hasLineOfSight(
  grid: readonly string[],
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  barricades: readonly Barricade[],
  extractionUnlocked = false,
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(dist / 0.6));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    // Outdoor runway has open sightlines
    if (extractionUnlocked && pz < -28.0 && Math.abs(px) < 5.0) continue;
    const { col, row } = worldToGrid(px, pz);
    if (isWallCellInGrid(grid, col, row)) return false;
    for (let j = 0; j < barricades.length; j++) {
      const b = barricades[j];
      if (b.state !== 'closed' && b.state !== 'closing') continue;
      const halfW = b.orientation === 'ew' ? b.width * 0.5 : 0.55;
      const halfD = b.orientation === 'ew' ? 0.55 : b.width * 0.5;
      if (px >= b.x - halfW && px <= b.x + halfW && pz >= b.z - halfD && pz <= b.z + halfD) {
        return false;
      }
    }
  }
  return true;
}

export function findGridPath(
  grid: readonly string[],
  startCol: number,
  startRow: number,
  goalCol: number,
  goalRow: number,
): Array<{ col: number; row: number }> {
  const rows = grid.length;
  const cols = grid[0].length;
  const sC = Math.max(0, Math.min(cols - 1, startCol));
  const sR = Math.max(0, Math.min(rows - 1, startRow));
  const gC = Math.max(0, Math.min(cols - 1, goalCol));
  const gR = Math.max(0, Math.min(rows - 1, goalRow));

  if (isWallCellInGrid(grid, sC, sR) || isWallCellInGrid(grid, gC, gR)) {
    return [];
  }
  if (sC === gC && sR === gR) {
    return [{ col: gC, row: gR }];
  }

  const visited = new Uint8Array(rows * cols);
  const parent = new Int32Array(rows * cols).fill(-1);
  const queue: number[] = [];
  const startIdx = sR * cols + sC;
  const goalIdx = gR * cols + gC;

  visited[startIdx] = 1;
  queue.push(startIdx);

  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];

  let head = 0;
  let found = false;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const r = Math.floor(cur / cols);
    const c = cur % cols;
    for (let i = 0; i < 4; i++) {
      const nc = c + dirs[i][0];
      const nr = r + dirs[i][1];
      if (isWallCellInGrid(grid, nc, nr)) continue;
      const nIdx = nr * cols + nc;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue.push(nIdx);
    }
  }

  if (!found) return [];

  const path: Array<{ col: number; row: number }> = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== startIdx) {
    path.push({ col: cur % cols, row: Math.floor(cur / cols) });
    cur = parent[cur];
  }
  path.reverse();
  return path;
}
