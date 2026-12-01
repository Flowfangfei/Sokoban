export type Direction = "up" | "down" | "left" | "right";
export type BlockKind = "crate" | "world";

export type Position = { x: number; y: number };
export type Entries = Record<Direction, Position>;

export type Block = Position & {
  id: string;
  kind: BlockKind;
  childId?: string;
};

export type World = {
  id: string;
  name: string;
  width: number;
  height: number;
  walls: Position[];
  goals: Position[];
  entries: Entries;
  blocks: Block[];
  parent?: { worldId: string; boxId: string };
};

export type Player = Position & { worldId: string };

export type Snapshot = {
  worlds: Record<string, World>;
  currentWorldId: string;
  player: Player;
  moves: number;
  complete: boolean;
};

export type GameState = Snapshot & {
  levelIndex: number;
  history: Snapshot[];
};

export type Level = {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  hint: string;
  difficulty: number;
  par: number;
  baseScore?: number;
  tutorial?: Array<{
    speaker: "player" | "crate" | "world";
    text: string;
  }>;
  build: () => { worlds: Record<string, World>; player: Player; rootId: string };
};

export const vectors: Record<Direction, Position> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const directionLabel: Record<Direction, string> = {
  up: "上",
  down: "下",
  left: "左",
  right: "右",
};

export const pos = (x: number, y: number): Position => ({ x, y });
export const samePos = (a: Position, b: Position) => a.x === b.x && a.y === b.y;

function entries(width: number, height: number): Entries {
  return {
    up: pos(Math.floor(width / 2), 0),
    down: pos(Math.floor(width / 2), height - 1),
    left: pos(0, Math.floor(height / 2)),
    right: pos(width - 1, Math.floor(height / 2)),
  };
}

function borderWalls(width: number, height: number, openings: Position[] = []) {
  const result: Position[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const isBorder = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      if (isBorder && !openings.some((opening) => samePos(opening, pos(x, y)))) {
        result.push(pos(x, y));
      }
    }
  }
  return result;
}

function room(
  id: string,
  name: string,
  width: number,
  height: number,
  options: {
    openEdges?: boolean;
    walls?: Position[];
    goals?: Position[];
    blocks?: Block[];
    parent?: World["parent"];
  } = {},
): World {
  const roomEntries = entries(width, height);
  const openings = options.openEdges ? Object.values(roomEntries) : [];
  return {
    id,
    name,
    width,
    height,
    entries: roomEntries,
    walls: [...borderWalls(width, height, openings), ...(options.walls ?? [])],
    goals: options.goals ?? [],
    blocks: options.blocks ?? [],
    parent: options.parent,
  };
}

export const levels: Level[] = [
  {
    id: "first-push",
    number: "01",
    title: "第一推动",
    subtitle: "把能量送到锚点",
    hint: "方向键控制移动。站在蓝色能量块旁继续前进，就能把它推动一格。",
    difficulty: 1,
    par: 1,
    tutorial: [
      { speaker: "player", text: "我是红块。用方向键、WASD 或左侧方向按钮移动我。" },
      { speaker: "crate", text: "我是蓝块。红块从旁边顶我时，我每次移动一格。把我送进金色锚点。" },
    ],
    build: () => {
      const root = room("l1-root", "起始平面", 7, 7, {
        goals: [pos(4, 3)],
        blocks: [{ id: "l1-c1", kind: "crate", x: 3, y: 3 }],
        walls: [pos(2, 1), pos(4, 5)],
      });
      return { worlds: { [root.id]: root }, player: { worldId: root.id, x: 2, y: 3 }, rootId: root.id };
    },
  },
  {
    id: "corner-route",
    number: "02",
    title: "转向",
    subtitle: "先让方块离开直线",
    hint: "目标在右上方。先把能量块推到中央，再绕到它的下方和左侧。",
    difficulty: 1,
    par: 8,
    tutorial: [
      { speaker: "crate", text: "蓝块只能被推，不能被拉。先想好你下一次要站在哪一边。" },
    ],
    build: () => {
      const root = room("l2-root", "转向室", 7, 7, {
        goals: [pos(4, 1)],
        blocks: [{ id: "l2-c1", kind: "crate", x: 2, y: 3 }],
        walls: [pos(1, 2), pos(4, 4), pos(5, 2)],
      });
      return { worlds: { [root.id]: root }, player: { worldId: root.id, x: 1, y: 3 }, rootId: root.id };
    },
  },
  {
    id: "moving-room",
    number: "03",
    title: "移动房间",
    subtitle: "先安放世界，再进入世界",
    hint: "世界箱还能向右移动。把它推到墙边，再继续向前进入内部。",
    difficulty: 2,
    par: 16,
    tutorial: [
      { speaker: "world", text: "我是世界块。前方有空间时你会推动我；我被挡住时，你再顶我就会进入内部。" },
      { speaker: "player", text: "上方的层级路径会告诉我现在位于哪一个世界。" },
    ],
    build: () => {
      const inner = room("l3-inner", "偏置空间", 6, 6, {
        openEdges: true,
        goals: [pos(4, 1)],
        blocks: [{ id: "l3-c1", kind: "crate", x: 2, y: 3 }],
        walls: [pos(2, 2), pos(4, 4)],
        parent: { worldId: "l3-root", boxId: "l3-w1" },
      });
      const root = room("l3-root", "轨道层", 8, 7, {
        blocks: [{ id: "l3-w1", kind: "world", childId: inner.id, x: 3, y: 3 }],
        walls: [pos(6, 3), pos(2, 1), pos(5, 5)],
      });
      return { worlds: { [root.id]: root, [inner.id]: inner }, player: { worldId: root.id, x: 2, y: 3 }, rootId: root.id };
    },
  },
  {
    id: "align-and-deliver",
    number: "04",
    title: "校准入口",
    subtitle: "世界必须先来到正确的位置",
    hint: "先从上方把世界箱推到能量块所在的一行，再绕到能量块左侧完成投递。",
    difficulty: 3,
    par: 21,
    tutorial: [
      { speaker: "world", text: "蓝块撞上我的开放入口时，会进入我的内部；入口被墙封住时则不能进入。" },
    ],
    build: () => {
      const inner = room("l4-inner", "接收室", 5, 5, {
        openEdges: true,
        goals: [pos(3, 1)],
        walls: [pos(2, 3)],
        parent: { worldId: "l4-root", boxId: "l4-w1" },
      });
      const root = room("l4-root", "校准层", 8, 7, {
        blocks: [
          { id: "l4-c1", kind: "crate", x: 2, y: 3 },
          { id: "l4-w1", kind: "world", childId: inner.id, x: 4, y: 2 },
        ],
        walls: [pos(4, 4), pos(5, 3), pos(2, 5)],
      });
      return { worlds: { [root.id]: root, [inner.id]: inner }, player: { worldId: root.id, x: 4, y: 1 }, rootId: root.id };
    },
  },
  {
    id: "push-out",
    number: "05",
    title: "由内向外",
    subtitle: "边界的另一侧紧挨着箱子",
    hint: "进入内部后，从能量块左侧连续推动，把它送出右侧缺口。",
    difficulty: 3,
    par: 13,
    build: () => {
      const inner = room("l5-inner", "翻转室", 5, 5, {
        openEdges: true,
        blocks: [{ id: "l5-c1", kind: "crate", x: 2, y: 2 }],
        walls: [pos(1, 1), pos(3, 3)],
        parent: { worldId: "l5-root", boxId: "l5-w1" },
      });
      const root = room("l5-root", "承接层", 7, 7, {
        goals: [pos(4, 3)],
        blocks: [{ id: "l5-w1", kind: "world", childId: inner.id, x: 3, y: 3 }],
        walls: [pos(3, 4), pos(1, 2), pos(5, 4)],
      });
      return { worlds: { [root.id]: root, [inner.id]: inner }, player: { worldId: root.id, x: 3, y: 2 }, rootId: root.id };
    },
  },
  {
    id: "turning-relay",
    number: "06",
    title: "转向中继",
    subtitle: "进去的是横向，出来的是纵向",
    hint: "把方块送入世界箱，在内部将它移到中央通道，再从下方推出。",
    difficulty: 4,
    par: 8,
    build: () => {
      const inner = room("l6-inner", "转向核心", 5, 5, {
        openEdges: true,
        walls: [pos(3, 1), pos(1, 3)],
        parent: { worldId: "l6-root", boxId: "l6-w1" },
      });
      const root = room("l6-root", "中继层", 7, 7, {
        goals: [pos(3, 4)],
        blocks: [
          { id: "l6-c1", kind: "crate", x: 2, y: 3 },
          { id: "l6-w1", kind: "world", childId: inner.id, x: 3, y: 3 },
        ],
        walls: [pos(4, 3), pos(2, 4), pos(1, 1), pos(5, 5)],
      });
      return { worlds: { [root.id]: root, [inner.id]: inner }, player: { worldId: root.id, x: 1, y: 3 }, rootId: root.id };
    },
  },
  {
    id: "twin-worlds",
    number: "07",
    title: "双重投递",
    subtitle: "两个世界，两条不同的路线",
    hint: "上下两个世界都需要一枚能量。完成一个世界后，从缺口返回外层处理另一个。",
    difficulty: 4,
    par: 22,
    build: () => {
      const upper = room("l7-upper", "上层世界", 5, 5, {
        openEdges: true,
        goals: [pos(2, 1)],
        walls: [pos(3, 3)],
        parent: { worldId: "l7-root", boxId: "l7-w1" },
      });
      const lower = room("l7-lower", "下层世界", 5, 5, {
        openEdges: true,
        goals: [pos(2, 3)],
        walls: [pos(3, 1)],
        parent: { worldId: "l7-root", boxId: "l7-w2" },
      });
      const root = room("l7-root", "分流层", 8, 7, {
        blocks: [
          { id: "l7-c1", kind: "crate", x: 2, y: 2 },
          { id: "l7-c2", kind: "crate", x: 2, y: 4 },
          { id: "l7-w1", kind: "world", childId: upper.id, x: 4, y: 2 },
          { id: "l7-w2", kind: "world", childId: lower.id, x: 4, y: 4 },
        ],
        walls: [pos(5, 2), pos(5, 4), pos(3, 3)],
      });
      return {
        worlds: { [root.id]: root, [upper.id]: upper, [lower.id]: lower },
        player: { worldId: root.id, x: 1, y: 3 },
        rootId: root.id,
      };
    },
  },
  {
    id: "deep-alignment",
    number: "08",
    title: "深层校准",
    subtitle: "先布置里面的世界，再从外面投递",
    hint: "先从上方进入第一层，把里面的世界箱向下推到中央；返回表层后，再把能量一路送进核心。",
    difficulty: 5,
    par: 20,
    build: () => {
      const core = room("l8-core", "核心", 5, 5, {
        openEdges: true,
        goals: [pos(3, 2)],
        walls: [pos(4, 2)],
        parent: { worldId: "l8-inner", boxId: "l8-w2" },
      });
      const inner = room("l8-inner", "折叠层", 7, 7, {
        openEdges: true,
        blocks: [{ id: "l8-w2", kind: "world", childId: core.id, x: 3, y: 2 }],
        walls: [pos(3, 4), pos(4, 3), pos(1, 4), pos(5, 1)],
        parent: { worldId: "l8-root", boxId: "l8-w1" },
      });
      const root = room("l8-root", "表层", 8, 7, {
        blocks: [
          { id: "l8-c1", kind: "crate", x: 2, y: 3 },
          { id: "l8-w1", kind: "world", childId: inner.id, x: 5, y: 3 },
        ],
        walls: [pos(5, 4), pos(6, 3), pos(2, 5)],
      });
      return {
        worlds: { [root.id]: root, [inner.id]: inner, [core.id]: core },
        player: { worldId: root.id, x: 5, y: 2 },
        rootId: root.id,
      };
    },
  },
  {
    id: "wall-squeeze",
    number: "09",
    title: "墙边挤压",
    subtitle: "世界向前，能量向内",
    hint: "红、世界、蓝、墙排成一线。继续向右，让世界块把蓝块从右侧入口挤进内部。",
    difficulty: 3,
    par: 10,
    baseScore: 5000,
    tutorial: [
      { speaker: "world", text: "当我和蓝块一起被顶在墙边时，我不会先吞掉红块。蓝块会从与我接触的入口被挤进来。" },
      { speaker: "crate", text: "我进入后会停在世界块对应入口的边界格，不会在内部再多走一格。" },
    ],
    build: () => {
      const inner = room("l9-inner", "挤压室", 5, 5, {
        openEdges: true,
        goals: [pos(2, 2)],
        parent: { worldId: "l9-root", boxId: "l9-w1" },
      });
      const root = room("l9-root", "压力层", 7, 7, {
        blocks: [
          { id: "l9-w1", kind: "world", childId: inner.id, x: 2, y: 3 },
          { id: "l9-c1", kind: "crate", x: 3, y: 3 },
        ],
        walls: [pos(4, 3), pos(1, 1), pos(5, 5)],
      });
      return { worlds: { [root.id]: root, [inner.id]: inner }, player: { worldId: root.id, x: 1, y: 3 }, rootId: root.id };
    },
  },
  {
    id: "exit-thrust",
    number: "10",
    title: "出口推力",
    subtitle: "出去的同时，再推一步",
    hint: "从右侧出口离开时，先把外面的蓝块推开；离开后再把它送往下方锚点。",
    difficulty: 3,
    par: 5,
    tutorial: [
      { speaker: "player", text: "出口外面有蓝块时，只要它后方有空间，我就能先把它推出一格，再从世界里出来。" },
    ],
    build: () => {
      const inner = room("l10-inner", "起跳室", 5, 5, {
        openEdges: true,
        parent: { worldId: "l10-root", boxId: "l10-w1" },
      });
      const root = room("l10-root", "外侧轨道", 7, 7, {
        goals: [pos(4, 4)],
        blocks: [
          { id: "l10-w1", kind: "world", childId: inner.id, x: 2, y: 2 },
          { id: "l10-c1", kind: "crate", x: 3, y: 2 },
        ],
        walls: [pos(1, 4), pos(5, 3)],
      });
      return { worlds: { [root.id]: root, [inner.id]: inner }, player: { worldId: inner.id, x: 4, y: 2 }, rootId: root.id };
    },
  },
  {
    id: "exchange-port",
    number: "11",
    title: "交换口",
    subtitle: "一枚进入，一枚离开",
    hint: "先把外侧蓝块挤进世界，再进入内部，把原有蓝块从左侧推出，最后处理新进来的蓝块。",
    difficulty: 4,
    par: 26,
    build: () => {
      const inner = room("l11-inner", "交换室", 5, 5, {
        openEdges: true,
        goals: [pos(2, 3)],
        blocks: [{ id: "l11-c-out", kind: "crate", x: 1, y: 2 }],
        parent: { worldId: "l11-root", boxId: "l11-w1" },
      });
      const root = room("l11-root", "交换层", 7, 7, {
        goals: [pos(3, 3)],
        blocks: [
          { id: "l11-w1", kind: "world", childId: inner.id, x: 3, y: 3 },
          { id: "l11-c-in", kind: "crate", x: 4, y: 3 },
        ],
        walls: [pos(5, 3), pos(1, 1), pos(5, 5)],
      });
      return { worlds: { [root.id]: root, [inner.id]: inner }, player: { worldId: root.id, x: 2, y: 3 }, rootId: root.id };
    },
  },
  {
    id: "world-relay",
    number: "12",
    title: "世界接力",
    subtitle: "从一个出口，直接进入下一个入口",
    hint: "把上层世界里的蓝块推出下口；随后离开时，再把它向下推进第二个世界。",
    difficulty: 4,
    par: 10,
    build: () => {
      const receiver = room("l12-receiver", "接收世界", 5, 5, {
        openEdges: true,
        goals: [pos(2, 2)],
        parent: { worldId: "l12-root", boxId: "l12-w2" },
      });
      const sender = room("l12-sender", "发送世界", 5, 5, {
        openEdges: true,
        blocks: [{ id: "l12-c1", kind: "crate", x: 2, y: 2 }],
        parent: { worldId: "l12-root", boxId: "l12-w1" },
      });
      const root = room("l12-root", "接力层", 7, 7, {
        blocks: [
          { id: "l12-w1", kind: "world", childId: sender.id, x: 3, y: 2 },
          { id: "l12-w2", kind: "world", childId: receiver.id, x: 3, y: 4 },
        ],
        walls: [pos(4, 2), pos(3, 5), pos(1, 4)],
      });
      return {
        worlds: { [root.id]: root, [sender.id]: sender, [receiver.id]: receiver },
        player: { worldId: root.id, x: 2, y: 2 },
        rootId: root.id,
      };
    },
  },
  {
    id: "nested-squeeze",
    number: "13",
    title: "双层挤压",
    subtitle: "同一枚能量，连续进入两个世界",
    hint: "先在表层完成一次墙边挤压；进入后，再推动里面的世界块完成第二次挤压。",
    difficulty: 5,
    par: 21,
    build: () => {
      const core = room("l13-core", "压力核心", 5, 5, {
        openEdges: true,
        goals: [pos(2, 2)],
        parent: { worldId: "l13-inner", boxId: "l13-w2" },
      });
      const inner = room("l13-inner", "第二压力层", 5, 5, {
        openEdges: true,
        blocks: [{ id: "l13-w2", kind: "world", childId: core.id, x: 2, y: 2 }],
        walls: [pos(4, 2)],
        parent: { worldId: "l13-root", boxId: "l13-w1" },
      });
      const root = room("l13-root", "第一压力层", 7, 7, {
        blocks: [
          { id: "l13-w1", kind: "world", childId: inner.id, x: 2, y: 3 },
          { id: "l13-c1", kind: "crate", x: 3, y: 3 },
        ],
        walls: [pos(4, 3), pos(1, 1), pos(5, 5)],
      });
      return {
        worlds: { [root.id]: root, [inner.id]: inner, [core.id]: core },
        player: { worldId: root.id, x: 1, y: 3 },
        rootId: root.id,
      };
    },
  },
  {
    id: "closed-loop",
    number: "14",
    title: "折叠回路",
    subtitle: "深入核心，再把另一枚能量带回表层",
    hint: "先把表层蓝块送入核心锚点；返回中层后，再把底部蓝块推出世界，完成表层锚点。",
    difficulty: 5,
    par: 10,
    build: () => {
      const core = room("l14-core", "回路核心", 5, 5, {
        openEdges: true,
        goals: [pos(2, 2)],
        parent: { worldId: "l14-inner", boxId: "l14-w2" },
      });
      const inner = room("l14-inner", "回路中层", 5, 5, {
        openEdges: true,
        blocks: [
          { id: "l14-w2", kind: "world", childId: core.id, x: 3, y: 2 },
          { id: "l14-c-out", kind: "crate", x: 2, y: 4 },
        ],
        walls: [pos(4, 2)],
        parent: { worldId: "l14-root", boxId: "l14-w1" },
      });
      const root = room("l14-root", "回路表层", 7, 7, {
        goals: [pos(3, 4)],
        blocks: [
          { id: "l14-c-in", kind: "crate", x: 2, y: 3 },
          { id: "l14-w1", kind: "world", childId: inner.id, x: 3, y: 3 },
        ],
        walls: [pos(4, 3), pos(1, 1), pos(5, 5)],
      });
      return {
        worlds: { [root.id]: root, [inner.id]: inner, [core.id]: core },
        player: { worldId: root.id, x: 1, y: 3 },
        rootId: root.id,
      };
    },
  },
];

export function createState(levelIndex: number): GameState {
  const setup = levels[levelIndex].build();
  return {
    worlds: setup.worlds,
    currentWorldId: setup.player.worldId,
    player: setup.player,
    moves: 0,
    complete: false,
    levelIndex,
    history: [],
  };
}

export function blockAt(world: World, x: number, y: number) {
  return world.blocks.find((block) => block.x === x && block.y === y);
}

export function isWall(world: World, x: number, y: number) {
  return world.walls.some((wall) => wall.x === x && wall.y === y);
}

function isOutside(world: World, x: number, y: number) {
  return x < 0 || y < 0 || x >= world.width || y >= world.height;
}

function entryForMovement(world: World, direction: Direction) {
  if (direction === "right") return world.entries.left;
  if (direction === "left") return world.entries.right;
  if (direction === "down") return world.entries.up;
  return world.entries.down;
}

function oppositeDirection(direction: Direction): Direction {
  if (direction === "right") return "left";
  if (direction === "left") return "right";
  if (direction === "down") return "up";
  return "down";
}

function exitForMovement(world: World, direction: Direction) {
  return entryForMovement(world, oppositeDirection(direction));
}

function removeBlock(world: World, blockId: string) {
  const index = world.blocks.findIndex((block) => block.id === blockId);
  if (index >= 0) world.blocks.splice(index, 1);
}

function hasWallSupportBeyond(
  worlds: Record<string, World>,
  world: World,
  block: Position,
  direction: Direction,
): boolean {
  const delta = vectors[direction];
  const next = pos(block.x + delta.x, block.y + delta.y);
  if (!isOutside(world, next.x, next.y)) return isWall(world, next.x, next.y);
  if (!world.parent) return false;

  const parentWorld = worlds[world.parent.worldId];
  const parentBox = parentWorld?.blocks.find((candidate) => candidate.id === world.parent?.boxId);
  if (!parentWorld || !parentBox) return false;
  return hasWallSupportBeyond(worlds, parentWorld, parentBox, direction);
}

function pushChainEndsAtWall(
  worlds: Record<string, World>,
  world: World,
  block: Block,
  direction: Direction,
  visited = new Set<string>(),
): boolean {
  const visitKey = `${world.id}:${block.id}:${direction}`;
  if (visited.has(visitKey)) return false;
  visited.add(visitKey);

  const delta = vectors[direction];
  const next = pos(block.x + delta.x, block.y + delta.y);
  if (isOutside(world, next.x, next.y)) {
    return hasWallSupportBeyond(worlds, world, block, direction);
  }
  if (isWall(world, next.x, next.y)) return true;

  const occupant = blockAt(world, next.x, next.y);
  return occupant ? pushChainEndsAtWall(worlds, world, occupant, direction, visited) : false;
}

function tryAbsorbPinnedCrate(
  worlds: Record<string, World>,
  world: World,
  worldBlock: Block,
  crate: Block,
  direction: Direction,
): boolean {
  if (worldBlock.kind !== "world" || crate.kind !== "crate" || !worldBlock.childId) return false;

  if (!pushChainEndsAtWall(worlds, world, crate, direction)) return false;

  const child = worlds[worldBlock.childId];
  const contactEntry = entryForMovement(child, oppositeDirection(direction));
  if (isWall(child, contactEntry.x, contactEntry.y)) return false;

  if (blockAt(child, contactEntry.x, contactEntry.y)) return false;

  const oldCratePosition = pos(crate.x, crate.y);
  removeBlock(world, crate.id);
  child.blocks.push({ ...crate, ...contactEntry });
  worldBlock.x = oldCratePosition.x;
  worldBlock.y = oldCratePosition.y;
  return true;
}

function tryTransferCrateToAdjacentWorld(
  worlds: Record<string, World>,
  sourceWorld: World,
  crate: Block,
  parentWorld: World,
  destination: Position,
  direction: Direction,
  visited: Set<string>,
  allowWallSqueeze: boolean,
): boolean {
  const sourceExit = exitForMovement(sourceWorld, direction);
  if (!samePos(crate, sourceExit) || isWall(sourceWorld, sourceExit.x, sourceExit.y)) return false;

  const targetBox = blockAt(parentWorld, destination.x, destination.y);
  if (targetBox?.kind !== "world" || !targetBox.childId) return false;
  const targetWorld = worlds[targetBox.childId];
  const targetEntry = entryForMovement(targetWorld, direction);
  if (isWall(targetWorld, targetEntry.x, targetEntry.y)) return false;

  const entryBlock = blockAt(targetWorld, targetEntry.x, targetEntry.y);
  if (
    entryBlock &&
    !tryPushBlock(worlds, targetWorld.id, entryBlock.id, direction, visited, allowWallSqueeze)
  ) return false;
  if (blockAt(targetWorld, targetEntry.x, targetEntry.y)) return false;

  removeBlock(sourceWorld, crate.id);
  targetWorld.blocks.push({ ...crate, ...targetEntry });
  return true;
}

function tryPushBlock(
  worlds: Record<string, World>,
  worldId: string,
  blockId: string,
  direction: Direction,
  visited = new Set<string>(),
  allowWallSqueeze = false,
): boolean {
  const visitKey = `${worldId}:${blockId}:${direction}`;
  if (visited.has(visitKey)) return false;
  visited.add(visitKey);

  const world = worlds[worldId];
  const block = world.blocks.find((candidate) => candidate.id === blockId);
  if (!block) return false;

  const delta = vectors[direction];
  const next = pos(block.x + delta.x, block.y + delta.y);

  if (isOutside(world, next.x, next.y)) {
    if (block.kind !== "crate" || !world.parent) return false;
    const parentWorld = worlds[world.parent.worldId];
    const parentBox = parentWorld.blocks.find((candidate) => candidate.id === world.parent?.boxId);
    if (!parentBox) return false;
    const destination = pos(parentBox.x + delta.x, parentBox.y + delta.y);
    if (
      !isOutside(parentWorld, destination.x, destination.y) &&
      tryTransferCrateToAdjacentWorld(
        worlds,
        world,
        block,
        parentWorld,
        destination,
        direction,
        visited,
        allowWallSqueeze,
      )
    ) return true;
    const outsideBlock = blockAt(parentWorld, destination.x, destination.y);
    if (
      outsideBlock?.kind === "crate" &&
      !tryPushBlock(
        worlds,
        parentWorld.id,
        outsideBlock.id,
        direction,
        visited,
        allowWallSqueeze,
      )
    ) return false;
    if (
      isOutside(parentWorld, destination.x, destination.y) ||
      isWall(parentWorld, destination.x, destination.y) ||
      blockAt(parentWorld, destination.x, destination.y)
    ) {
      return false;
    }
    removeBlock(world, block.id);
    parentWorld.blocks.push({ ...block, ...destination });
    return true;
  }

  if (isWall(world, next.x, next.y)) return false;
  const occupant = blockAt(world, next.x, next.y);

  if (!occupant) {
    block.x = next.x;
    block.y = next.y;
    return true;
  }

  if (occupant.kind === "crate") {
    if (tryPushBlock(worlds, worldId, occupant.id, direction, visited, allowWallSqueeze)) {
      block.x = next.x;
      block.y = next.y;
      return true;
    }

    return allowWallSqueeze && tryAbsorbPinnedCrate(worlds, world, block, occupant, direction);
  }

  if (block.kind === "crate" && occupant.kind === "world" && occupant.childId) {
    if (tryPushBlock(worlds, worldId, occupant.id, direction, visited, allowWallSqueeze)) {
      block.x = next.x;
      block.y = next.y;
      return true;
    }

    if (!allowWallSqueeze || !pushChainEndsAtWall(worlds, world, occupant, direction)) return false;

    const child = worlds[occupant.childId];
    const entry = entryForMovement(child, direction);
    if (isWall(child, entry.x, entry.y)) return false;
    const childOccupant = blockAt(child, entry.x, entry.y);
    if (
      childOccupant &&
      !tryPushBlock(worlds, child.id, childOccupant.id, direction, visited, allowWallSqueeze)
    ) return false;
    if (blockAt(child, entry.x, entry.y)) return false;
    removeBlock(world, block.id);
    child.blocks.push({ ...block, ...entry });
    return true;
  }

  return false;
}

function allGoalsFilled(worlds: Record<string, World>) {
  let goalCount = 0;
  for (const world of Object.values(worlds)) {
    for (const goal of world.goals) {
      goalCount += 1;
      const occupant = blockAt(world, goal.x, goal.y);
      if (!occupant || occupant.kind !== "crate") return false;
    }
  }
  return goalCount > 0;
}

export function movePlayer(state: GameState, direction: Direction): GameState {
  if (state.complete) return state;
  const worlds = structuredClone(state.worlds) as Record<string, World>;
  const player = { ...state.player };
  const world = worlds[player.worldId];
  const delta = vectors[direction];
  const next = pos(player.x + delta.x, player.y + delta.y);
  let moved = false;

  if (isOutside(world, next.x, next.y)) {
    if (world.parent) {
      const parentWorld = worlds[world.parent.worldId];
      const parentBox = parentWorld.blocks.find((block) => block.id === world.parent?.boxId);
      if (parentBox) {
        const destination = pos(parentBox.x + delta.x, parentBox.y + delta.y);
        const outsideBlock = blockAt(parentWorld, destination.x, destination.y);

        if (outsideBlock?.kind === "world" && outsideBlock.childId) {
          const sourceExit = exitForMovement(world, direction);
          const targetWorld = worlds[outsideBlock.childId];
          const targetEntry = entryForMovement(targetWorld, direction);
          if (
            samePos(player, sourceExit) &&
            !isWall(world, sourceExit.x, sourceExit.y) &&
            !isWall(targetWorld, targetEntry.x, targetEntry.y)
          ) {
            const entryBlock = blockAt(targetWorld, targetEntry.x, targetEntry.y);
            const entryCleared =
              !entryBlock ||
              tryPushBlock(worlds, targetWorld.id, entryBlock.id, direction, new Set<string>(), true);
            if (entryCleared && !blockAt(targetWorld, targetEntry.x, targetEntry.y)) {
              player.worldId = targetWorld.id;
              player.x = targetEntry.x;
              player.y = targetEntry.y;
              moved = true;
            }
          }
        }

        // A non-portal exit keeps the ordinary pushing priority: a movable
        // crate is pushed away before the player occupies its old cell.
        const exitCleared =
          !outsideBlock ||
          (outsideBlock.kind === "crate" &&
            tryPushBlock(worlds, parentWorld.id, outsideBlock.id, direction, new Set<string>(), true));

        if (
          !moved &&
          !isOutside(parentWorld, destination.x, destination.y) &&
          !isWall(parentWorld, destination.x, destination.y) &&
          exitCleared &&
          !blockAt(parentWorld, destination.x, destination.y)
        ) {
          player.worldId = parentWorld.id;
          player.x = destination.x;
          player.y = destination.y;
          moved = true;
        }
      }
    }
  } else if (!isWall(world, next.x, next.y)) {
    const occupant = blockAt(world, next.x, next.y);
    if (!occupant) {
      player.x = next.x;
      player.y = next.y;
      moved = true;
    } else if (occupant.kind === "crate") {
      if (tryPushBlock(worlds, world.id, occupant.id, direction, new Set<string>(), true)) {
        player.x = next.x;
        player.y = next.y;
        moved = true;
      }
    } else if (occupant.kind === "world" && occupant.childId) {
      if (tryPushBlock(worlds, world.id, occupant.id, direction, new Set<string>(), true)) {
        player.x = next.x;
        player.y = next.y;
        moved = true;
      } else if (pushChainEndsAtWall(worlds, world, occupant, direction)) {
        const child = worlds[occupant.childId];
        const entry = entryForMovement(child, direction);
        if (!isWall(child, entry.x, entry.y)) {
          const entryBlock = blockAt(child, entry.x, entry.y);
          const cleared =
            !entryBlock ||
            tryPushBlock(worlds, child.id, entryBlock.id, direction, new Set<string>(), true);
          if (cleared && !blockAt(child, entry.x, entry.y)) {
            player.worldId = child.id;
            player.x = entry.x;
            player.y = entry.y;
            moved = true;
          }
        }
      }
    }
  }

  if (!moved) return state;

  const previous: Snapshot = {
    worlds: state.worlds,
    currentWorldId: state.currentWorldId,
    player: state.player,
    moves: state.moves,
    complete: state.complete,
  };

  return {
    ...state,
    worlds,
    player,
    currentWorldId: player.worldId,
    moves: state.moves + 1,
    complete: allGoalsFilled(worlds),
    history: [...state.history, previous],
  };
}

export type Action =
  | { type: "move"; direction: Direction }
  | { type: "undo" }
  | { type: "restart" }
  | { type: "load"; levelIndex: number };

export function reducer(state: GameState, action: Action): GameState {
  if (action.type === "move") return movePlayer(state, action.direction);
  if (action.type === "restart") return createState(state.levelIndex);
  if (action.type === "load") return createState(action.levelIndex);
  if (action.type === "undo") {
    const previous = state.history.at(-1);
    if (!previous) return state;
    return { ...previous, levelIndex: state.levelIndex, history: state.history.slice(0, -1) };
  }
  return state;
}

export function getTrail(worlds: Record<string, World>, worldId: string) {
  const trail: World[] = [];
  let current: World | undefined = worlds[worldId];
  while (current) {
    trail.unshift(current);
    current = current.parent ? worlds[current.parent.worldId] : undefined;
  }
  return trail;
}

export function stateKey(state: GameState) {
  const blocks = Object.values(state.worlds)
    .flatMap((world) => world.blocks.map((block) => `${block.id}:${world.id}:${block.x}:${block.y}`))
    .sort()
    .join("|");
  return `${state.player.worldId}:${state.player.x}:${state.player.y}#${blocks}`;
}

export function calculateScore(level: Level, moves: number) {
  const safeMoves = Math.max(1, moves);
  const overPar = Math.max(0, safeMoves - level.par);
  const base = level.baseScore ?? level.difficulty * 1000;
  const score = Math.max(
    Math.round(base * 0.25),
    base - overPar * 35 * level.difficulty,
  );
  const stars = safeMoves <= level.par ? 3 : safeMoves <= Math.ceil(level.par * 1.5) ? 2 : 1;
  return { score, stars, par: level.par, difficulty: level.difficulty };
}
