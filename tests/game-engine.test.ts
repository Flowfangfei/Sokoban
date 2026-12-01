import assert from "node:assert/strict";
import test from "node:test";
import { calculateScore, createState, levels, movePlayer, stateKey } from "../app/game-engine.ts";
import type { Direction, GameState, World } from "../app/game-engine.ts";

const directions: Direction[] = ["up", "down", "left", "right"];
const arrows: Record<Direction, string> = { up: "↑", down: "↓", left: "←", right: "→" };

function solve(levelIndex: number, maxStates = 180_000) {
  const start = createState(levelIndex);
  const queue: Array<{ state: GameState; path: Direction[] }> = [{ state: start, path: [] }];
  const visited = new Set([stateKey(start)]);

  for (let cursor = 0; cursor < queue.length && visited.size <= maxStates; cursor += 1) {
    const current = queue[cursor];
    for (const direction of directions) {
      const moved = movePlayer(current.state, direction);
      if (moved === current.state) continue;
      const next = { ...moved, history: [] };
      const path = [...current.path, direction];
      if (next.complete) return { path, visited: visited.size };
      const key = stateKey(next);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ state: next, path });
      }
    }
  }

  return { path: null, visited: visited.size };
}

test("all designed levels have a verified solution", async (t) => {
  for (let index = 0; index < levels.length; index += 1) {
    await t.test(`${levels[index].number} ${levels[index].title}`, () => {
      const result = solve(index);
      assert.ok(result.path, `no solution found after ${result.visited} states`);
      assert.ok(result.path.length > 0);
      t.diagnostic(`solution ${result.path.map((direction) => arrows[direction]).join("")} (${result.path.length} moves, ${result.visited} states)`);
    });
  }
});

function openWorld(id: string, name: string, parent?: World["parent"]): World {
  return {
    id,
    name,
    width: 5,
    height: 5,
    walls: [],
    goals: [],
    entries: {
      up: { x: 2, y: 0 },
      down: { x: 2, y: 4 },
      left: { x: 0, y: 2 },
      right: { x: 4, y: 2 },
    },
    blocks: [],
    parent,
  };
}

for (const scenario of [
  { direction: "right" as const, player: { x: 0, y: 2 }, crate: { x: 1, y: 2 }, world: { x: 2, y: 2 }, wall: { x: 3, y: 2 }, entry: { x: 0, y: 2 } },
  { direction: "left" as const, player: { x: 4, y: 2 }, crate: { x: 3, y: 2 }, world: { x: 2, y: 2 }, wall: { x: 1, y: 2 }, entry: { x: 4, y: 2 } },
  { direction: "down" as const, player: { x: 2, y: 0 }, crate: { x: 2, y: 1 }, world: { x: 2, y: 2 }, wall: { x: 2, y: 3 }, entry: { x: 2, y: 0 } },
  { direction: "up" as const, player: { x: 2, y: 4 }, crate: { x: 2, y: 3 }, world: { x: 2, y: 2 }, wall: { x: 2, y: 1 }, entry: { x: 2, y: 4 } },
]) {
  test(`normal ${scenario.direction} crate entry stops on the world's boundary tile`, () => {
    const root = openWorld(`normal-${scenario.direction}-root`, "外层");
    const inner = openWorld(`normal-${scenario.direction}-inner`, "内层", { worldId: root.id, boxId: "normal-world" });
    root.blocks = [
      { id: "normal-crate", kind: "crate", ...scenario.crate },
      { id: "normal-world", kind: "world", childId: inner.id, ...scenario.world },
    ];
    root.walls = [scenario.wall];
    const state: GameState = {
      worlds: { [root.id]: root, [inner.id]: inner },
      currentWorldId: root.id,
      player: { worldId: root.id, ...scenario.player },
      moves: 0,
      complete: false,
      levelIndex: 0,
      history: [],
    };

    const next = movePlayer(state, scenario.direction);
    assert.deepEqual(next.player, { worldId: root.id, ...scenario.crate });
    assert.deepEqual(
      next.worlds[root.id].blocks.find((block) => block.id === "normal-world"),
      { id: "normal-world", kind: "world", childId: inner.id, ...scenario.world },
    );
    assert.deepEqual(
      next.worlds[inner.id].blocks.find((block) => block.id === "normal-crate"),
      { id: "normal-crate", kind: "crate", ...scenario.entry },
    );
  });
}

test("a crate and an unpinned world move together instead of entering", () => {
  const root = openWorld("free-normal-root", "外层");
  const inner = openWorld("free-normal-inner", "内层", { worldId: root.id, boxId: "free-normal-world" });
  root.blocks = [
    { id: "free-normal-crate", kind: "crate", x: 1, y: 2 },
    { id: "free-normal-world", kind: "world", childId: inner.id, x: 2, y: 2 },
  ];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: root.id,
    player: { worldId: root.id, x: 0, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.deepEqual(next.player, { worldId: root.id, x: 1, y: 2 });
  assert.deepEqual(
    next.worlds[root.id].blocks.find((block) => block.id === "free-normal-crate"),
    { id: "free-normal-crate", kind: "crate", x: 2, y: 2 },
  );
  assert.deepEqual(
    next.worlds[root.id].blocks.find((block) => block.id === "free-normal-world"),
    { id: "free-normal-world", kind: "world", childId: inner.id, x: 3, y: 2 },
  );
  assert.equal(next.worlds[inner.id].blocks.length, 0);
});

test("a player normally pushes a world and a crate together when there is space", () => {
  const root = openWorld("chain-root", "外层");
  const inner = openWorld("chain-inner", "内层", { worldId: root.id, boxId: "chain-world" });
  root.blocks = [
    { id: "chain-world", kind: "world", childId: inner.id, x: 1, y: 2 },
    { id: "chain-crate", kind: "crate", x: 2, y: 2 },
  ];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: root.id,
    player: { worldId: root.id, x: 0, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.deepEqual(next.player, { worldId: root.id, x: 1, y: 2 });
  assert.deepEqual(
    next.worlds[root.id].blocks.find((block) => block.id === "chain-world"),
    { id: "chain-world", kind: "world", childId: inner.id, x: 2, y: 2 },
  );
  assert.deepEqual(
    next.worlds[root.id].blocks.find((block) => block.id === "chain-crate"),
    { id: "chain-crate", kind: "crate", x: 3, y: 2 },
  );
});

for (const scenario of [
  { direction: "right" as const, player: { x: 0, y: 2 }, world: { x: 1, y: 2 }, crate: { x: 2, y: 2 }, wall: { x: 3, y: 2 }, entry: { x: 4, y: 2 } },
  { direction: "left" as const, player: { x: 4, y: 2 }, world: { x: 3, y: 2 }, crate: { x: 2, y: 2 }, wall: { x: 1, y: 2 }, entry: { x: 0, y: 2 } },
  { direction: "down" as const, player: { x: 2, y: 0 }, world: { x: 2, y: 1 }, crate: { x: 2, y: 2 }, wall: { x: 2, y: 3 }, entry: { x: 2, y: 4 } },
  { direction: "up" as const, player: { x: 2, y: 4 }, world: { x: 2, y: 3 }, crate: { x: 2, y: 2 }, wall: { x: 2, y: 1 }, entry: { x: 2, y: 0 } },
]) {
  test(`a ${scenario.direction} wall squeeze stops the crate on the matching boundary entrance`, () => {
    const root = openWorld(`squeeze-${scenario.direction}-root`, "外层");
    const inner = openWorld(`squeeze-${scenario.direction}-inner`, "内层", { worldId: root.id, boxId: "squeeze-world" });
    root.blocks = [
      { id: "squeeze-world", kind: "world", childId: inner.id, ...scenario.world },
      { id: "squeeze-crate", kind: "crate", ...scenario.crate },
    ];
    root.walls = [scenario.wall];
    const state: GameState = {
      worlds: { [root.id]: root, [inner.id]: inner },
      currentWorldId: root.id,
      player: { worldId: root.id, ...scenario.player },
      moves: 0,
      complete: false,
      levelIndex: 0,
      history: [],
    };

    const next = movePlayer(state, scenario.direction);
    assert.deepEqual(next.player, { worldId: root.id, ...scenario.world });
    assert.deepEqual(
      next.worlds[root.id].blocks.find((block) => block.id === "squeeze-world"),
      { id: "squeeze-world", kind: "world", childId: inner.id, ...scenario.crate },
    );
    assert.deepEqual(
      next.worlds[inner.id].blocks.find((block) => block.id === "squeeze-crate"),
      { id: "squeeze-crate", kind: "crate", ...scenario.entry },
    );
  });
}

test("a wall squeeze only requires the opening that touches the entering crate", () => {
  const root = openWorld("closed-squeeze-root", "外层");
  const inner = openWorld("closed-squeeze-inner", "内层", { worldId: root.id, boxId: "closed-squeeze-world" });
  root.blocks = [
    { id: "closed-squeeze-world", kind: "world", childId: inner.id, x: 1, y: 2 },
    { id: "closed-squeeze-crate", kind: "crate", x: 2, y: 2 },
  ];
  root.walls = [{ x: 3, y: 2 }];
  inner.walls = [{ x: 0, y: 2 }];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: root.id,
    player: { worldId: root.id, x: 0, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.deepEqual(next.player, { worldId: root.id, x: 1, y: 2 });
  assert.deepEqual(
    next.worlds[root.id].blocks.find((block) => block.id === "closed-squeeze-world"),
    { id: "closed-squeeze-world", kind: "world", childId: inner.id, x: 2, y: 2 },
  );
  assert.deepEqual(
    next.worlds[inner.id].blocks.find((block) => block.id === "closed-squeeze-crate"),
    { id: "closed-squeeze-crate", kind: "crate", x: 4, y: 2 },
  );
});

test("a leftward squeeze accepts the crate even when the player's side is closed", () => {
  const root = openWorld("left-contact-only-root", "外层");
  const inner = openWorld("left-contact-only-inner", "内层", { worldId: root.id, boxId: "left-contact-only-world" });
  root.blocks = [
    { id: "left-contact-only-crate", kind: "crate", x: 2, y: 2 },
    { id: "left-contact-only-world", kind: "world", childId: inner.id, x: 3, y: 2 },
  ];
  root.walls = [{ x: 1, y: 2 }];
  inner.walls = [{ x: 4, y: 2 }];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: root.id,
    player: { worldId: root.id, x: 4, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "left");
  assert.deepEqual(next.player, { worldId: root.id, x: 3, y: 2 });
  assert.deepEqual(
    next.worlds[root.id].blocks.find((block) => block.id === "left-contact-only-world"),
    { id: "left-contact-only-world", kind: "world", childId: inner.id, x: 2, y: 2 },
  );
  assert.deepEqual(
    next.worlds[inner.id].blocks.find((block) => block.id === "left-contact-only-crate"),
    { id: "left-contact-only-crate", kind: "crate", x: 0, y: 2 },
  );
});

test("the player enters when the crate-facing opening is closed and the player-facing opening is open", () => {
  const root = openWorld("player-fallback-root", "外层");
  const inner = openWorld("player-fallback-inner", "内层", { worldId: root.id, boxId: "player-fallback-world" });
  root.blocks = [
    { id: "player-fallback-world", kind: "world", childId: inner.id, x: 1, y: 2 },
    { id: "player-fallback-crate", kind: "crate", x: 2, y: 2 },
  ];
  root.walls = [{ x: 3, y: 2 }];
  inner.walls = [{ x: 4, y: 2 }];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: root.id,
    player: { worldId: root.id, x: 0, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.deepEqual(next.player, { worldId: inner.id, x: 0, y: 2 });
  assert.deepEqual(next.worlds[root.id].blocks, root.blocks);
});

test("the player does not enter an unmovable world when the push chain does not end at a wall", () => {
  const root = openWorld("unsupported-player-entry-root", "外层");
  const inner = openWorld("unsupported-player-entry-inner", "内层", {
    worldId: root.id,
    boxId: "unsupported-player-entry-world",
  });
  root.blocks = [{
    id: "unsupported-player-entry-world",
    kind: "world",
    childId: inner.id,
    x: 4,
    y: 2,
  }];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: root.id,
    player: { worldId: root.id, x: 3, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  assert.equal(movePlayer(state, "right"), state);
});

test("a pushed crate next to a world has priority when a longer chain ends at a wall", () => {
  const root = openWorld("indirect-squeeze-root", "外层");
  const inner = openWorld("indirect-squeeze-inner", "内层", { worldId: root.id, boxId: "indirect-squeeze-world" });
  root.blocks = [
    { id: "rear-crate", kind: "crate", x: 1, y: 2 },
    { id: "indirect-squeeze-world", kind: "world", childId: inner.id, x: 2, y: 2 },
    { id: "front-crate", kind: "crate", x: 3, y: 2 },
  ];
  root.walls = [{ x: 4, y: 2 }];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: root.id,
    player: { worldId: root.id, x: 0, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.deepEqual(next.player, { worldId: root.id, x: 1, y: 2 });
  assert.deepEqual(
    next.worlds[root.id].blocks.find((block) => block.id === "rear-crate"),
    { id: "rear-crate", kind: "crate", x: 2, y: 2 },
  );
  assert.deepEqual(
    next.worlds[root.id].blocks.find((block) => block.id === "indirect-squeeze-world"),
    { id: "indirect-squeeze-world", kind: "world", childId: inner.id, x: 3, y: 2 },
  );
  assert.deepEqual(
    next.worlds[inner.id].blocks.find((block) => block.id === "front-crate"),
    { id: "front-crate", kind: "crate", x: 4, y: 2 },
  );
});

test("a blocked chain without a wall does not squeeze any block into a world", () => {
  const root = openWorld("wall-free-chain-root", "外层");
  const inner = openWorld("wall-free-chain-inner", "内层", { worldId: root.id, boxId: "wall-free-chain-world" });
  root.blocks = [
    { id: "wall-free-rear-crate", kind: "crate", x: 1, y: 2 },
    { id: "wall-free-chain-world", kind: "world", childId: inner.id, x: 2, y: 2 },
    { id: "wall-free-front-crate", kind: "crate", x: 3, y: 2 },
    { id: "wall-free-front-world", kind: "world", childId: "wall-free-unused", x: 4, y: 2 },
  ];
  const unused = openWorld("wall-free-unused", "未使用内层", { worldId: root.id, boxId: "wall-free-front-world" });
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner, [unused.id]: unused },
    currentWorldId: root.id,
    player: { worldId: root.id, x: 0, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  assert.equal(movePlayer(state, "right"), state);
});

test("a longer mixed chain moves together when there is free space", () => {
  const root = openWorld("free-mixed-chain-root", "外层");
  root.width = 8;
  const firstInner = openWorld("free-mixed-chain-first", "第一内层", { worldId: root.id, boxId: "free-mixed-world-1" });
  const secondInner = openWorld("free-mixed-chain-second", "第二内层", { worldId: root.id, boxId: "free-mixed-world-2" });
  root.blocks = [
    { id: "free-mixed-crate-1", kind: "crate", x: 1, y: 2 },
    { id: "free-mixed-world-1", kind: "world", childId: firstInner.id, x: 2, y: 2 },
    { id: "free-mixed-crate-2", kind: "crate", x: 3, y: 2 },
    { id: "free-mixed-world-2", kind: "world", childId: secondInner.id, x: 4, y: 2 },
  ];
  const state: GameState = {
    worlds: { [root.id]: root, [firstInner.id]: firstInner, [secondInner.id]: secondInner },
    currentWorldId: root.id,
    player: { worldId: root.id, x: 0, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.deepEqual(next.player, { worldId: root.id, x: 1, y: 2 });
  for (const [id, x] of [
    ["free-mixed-crate-1", 2],
    ["free-mixed-world-1", 3],
    ["free-mixed-crate-2", 4],
    ["free-mixed-world-2", 5],
  ] as const) {
    assert.equal(next.worlds[root.id].blocks.find((block) => block.id === id)?.x, x);
  }
});

for (const scenario of [
  { direction: "right" as const, player: { x: 2, y: 2 }, crate: { x: 3, y: 2 }, world: { x: 4, y: 2 }, parentWall: { x: 3, y: 2 }, entry: { x: 0, y: 2 } },
  { direction: "left" as const, player: { x: 2, y: 2 }, crate: { x: 1, y: 2 }, world: { x: 0, y: 2 }, parentWall: { x: 1, y: 2 }, entry: { x: 4, y: 2 } },
  { direction: "down" as const, player: { x: 2, y: 2 }, crate: { x: 2, y: 3 }, world: { x: 2, y: 4 }, parentWall: { x: 2, y: 3 }, entry: { x: 2, y: 0 } },
  { direction: "up" as const, player: { x: 2, y: 2 }, crate: { x: 2, y: 1 }, world: { x: 2, y: 0 }, parentWall: { x: 2, y: 1 }, entry: { x: 2, y: 4 } },
]) {
  test(`a ${scenario.direction} parent-layer wall supports nested crate entry`, () => {
    const root = openWorld(`nested-support-${scenario.direction}-root`, "外层");
    const middle = openWorld(`nested-support-${scenario.direction}-middle`, "中层", {
      worldId: root.id,
      boxId: `nested-support-${scenario.direction}-middle-box`,
    });
    const core = openWorld(`nested-support-${scenario.direction}-core`, "内层", {
      worldId: middle.id,
      boxId: `nested-support-${scenario.direction}-inner-box`,
    });
    root.blocks = [{
      id: `nested-support-${scenario.direction}-middle-box`,
      kind: "world",
      childId: middle.id,
      x: 2,
      y: 2,
    }];
    root.walls = [scenario.parentWall];
    middle.blocks = [
      { id: `nested-support-${scenario.direction}-crate`, kind: "crate", ...scenario.crate },
      { id: `nested-support-${scenario.direction}-inner-box`, kind: "world", childId: core.id, ...scenario.world },
    ];
    const state: GameState = {
      worlds: { [root.id]: root, [middle.id]: middle, [core.id]: core },
      currentWorldId: middle.id,
      player: { worldId: middle.id, ...scenario.player },
      moves: 0,
      complete: false,
      levelIndex: 12,
      history: [],
    };

    const next = movePlayer(state, scenario.direction);
    assert.deepEqual(next.player, { worldId: middle.id, ...scenario.crate });
    assert.deepEqual(
      next.worlds[middle.id].blocks.find((block) => block.id === `nested-support-${scenario.direction}-inner-box`),
      { id: `nested-support-${scenario.direction}-inner-box`, kind: "world", childId: core.id, ...scenario.world },
    );
    assert.deepEqual(
      next.worlds[core.id].blocks.find((block) => block.id === `nested-support-${scenario.direction}-crate`),
      { id: `nested-support-${scenario.direction}-crate`, kind: "crate", ...scenario.entry },
    );
  });
}

test("a nested crate still cannot enter when the parent-layer side is not a wall", () => {
  const root = openWorld("unsupported-nested-root", "外层");
  const middle = openWorld("unsupported-nested-middle", "中层", {
    worldId: root.id,
    boxId: "unsupported-middle-box",
  });
  const core = openWorld("unsupported-nested-core", "内层", {
    worldId: middle.id,
    boxId: "unsupported-inner-box",
  });
  root.blocks = [{ id: "unsupported-middle-box", kind: "world", childId: middle.id, x: 2, y: 2 }];
  middle.blocks = [
    { id: "unsupported-crate", kind: "crate", x: 2, y: 3 },
    { id: "unsupported-inner-box", kind: "world", childId: core.id, x: 2, y: 4 },
  ];
  const state: GameState = {
    worlds: { [root.id]: root, [middle.id]: middle, [core.id]: core },
    currentWorldId: middle.id,
    player: { worldId: middle.id, x: 2, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 12,
    history: [],
  };

  assert.equal(movePlayer(state, "down"), state);
});

test("a player exiting a world pushes an outside crate and occupies its old cell", () => {
  const root = openWorld("exit-root", "外层");
  const inner = openWorld("exit-inner", "内层", { worldId: root.id, boxId: "exit-world" });
  root.blocks = [
    { id: "exit-world", kind: "world", childId: inner.id, x: 2, y: 2 },
    { id: "exit-crate", kind: "crate", x: 3, y: 2 },
  ];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: inner.id,
    player: { worldId: inner.id, x: 4, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.deepEqual(next.player, { worldId: root.id, x: 3, y: 2 });
  assert.deepEqual(
    next.worlds[root.id].blocks.find((block) => block.id === "exit-crate"),
    { id: "exit-crate", kind: "crate", x: 4, y: 2 },
  );
});

test("an outside crate still blocks exit when it has no room to move", () => {
  const root = openWorld("blocked-root", "外层");
  const inner = openWorld("blocked-inner", "内层", { worldId: root.id, boxId: "blocked-world" });
  root.blocks = [
    { id: "blocked-world", kind: "world", childId: inner.id, x: 2, y: 2 },
    { id: "blocked-crate", kind: "crate", x: 3, y: 2 },
  ];
  root.walls = [{ x: 4, y: 2 }];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: inner.id,
    player: { worldId: inner.id, x: 4, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.equal(next, state);
});

for (const scenario of [
  { direction: "right" as const, sourceExit: { x: 4, y: 2 }, player: { x: 3, y: 2 }, outside: { x: 3, y: 2 }, pushed: { x: 4, y: 2 } },
  { direction: "left" as const, sourceExit: { x: 0, y: 2 }, player: { x: 1, y: 2 }, outside: { x: 1, y: 2 }, pushed: { x: 0, y: 2 } },
  { direction: "down" as const, sourceExit: { x: 2, y: 4 }, player: { x: 2, y: 3 }, outside: { x: 2, y: 3 }, pushed: { x: 2, y: 4 } },
  { direction: "up" as const, sourceExit: { x: 2, y: 0 }, player: { x: 2, y: 1 }, outside: { x: 2, y: 1 }, pushed: { x: 2, y: 0 } },
]) {
  test(`an inner crate exits ${scenario.direction} by pushing an outside crate one cell`, () => {
    const root = openWorld(`crate-exit-${scenario.direction}-root`, "外层");
    const inner = openWorld(`crate-exit-${scenario.direction}-inner`, "内层", {
      worldId: root.id,
      boxId: `crate-exit-${scenario.direction}-world`,
    });
    root.blocks = [
      { id: `crate-exit-${scenario.direction}-world`, kind: "world", childId: inner.id, x: 2, y: 2 },
      { id: `crate-exit-${scenario.direction}-outside`, kind: "crate", ...scenario.outside },
    ];
    inner.blocks = [{ id: `crate-exit-${scenario.direction}-inside`, kind: "crate", ...scenario.sourceExit }];
    const state: GameState = {
      worlds: { [root.id]: root, [inner.id]: inner },
      currentWorldId: inner.id,
      player: { worldId: inner.id, ...scenario.player },
      moves: 0,
      complete: false,
      levelIndex: 0,
      history: [],
    };

    const next = movePlayer(state, scenario.direction);
    assert.deepEqual(next.player, { worldId: inner.id, ...scenario.sourceExit });
    assert.equal(next.worlds[inner.id].blocks.length, 0);
    assert.deepEqual(
      next.worlds[root.id].blocks.find((block) => block.id === `crate-exit-${scenario.direction}-inside`),
      { id: `crate-exit-${scenario.direction}-inside`, kind: "crate", ...scenario.outside },
    );
    assert.deepEqual(
      next.worlds[root.id].blocks.find((block) => block.id === `crate-exit-${scenario.direction}-outside`),
      { id: `crate-exit-${scenario.direction}-outside`, kind: "crate", ...scenario.pushed },
    );
  });
}

test("an inner crate cannot exit when the outside crate is pinned directly by a wall", () => {
  const root = openWorld("wall-blocked-crate-exit-root", "外层");
  const inner = openWorld("wall-blocked-crate-exit-inner", "内层", {
    worldId: root.id,
    boxId: "wall-blocked-crate-exit-world",
  });
  root.blocks = [
    { id: "wall-blocked-crate-exit-world", kind: "world", childId: inner.id, x: 2, y: 2 },
    { id: "wall-blocked-crate-exit-outside", kind: "crate", x: 3, y: 2 },
  ];
  root.walls = [{ x: 4, y: 2 }];
  inner.blocks = [{ id: "wall-blocked-crate-exit-inside", kind: "crate", x: 4, y: 2 }];
  const state: GameState = {
    worlds: { [root.id]: root, [inner.id]: inner },
    currentWorldId: inner.id,
    player: { worldId: inner.id, x: 3, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  assert.equal(movePlayer(state, "right"), state);
});

test("a player crosses directly between adjacent worlds with facing openings", () => {
  const root = openWorld("player-portal-root", "外层");
  const source = openWorld("player-portal-source", "来源世界", { worldId: root.id, boxId: "player-source-box" });
  const target = openWorld("player-portal-target", "目标世界", { worldId: root.id, boxId: "player-target-box" });
  root.blocks = [
    { id: "player-source-box", kind: "world", childId: source.id, x: 2, y: 2 },
    { id: "player-target-box", kind: "world", childId: target.id, x: 3, y: 2 },
  ];
  const state: GameState = {
    worlds: { [root.id]: root, [source.id]: source, [target.id]: target },
    currentWorldId: source.id,
    player: { worldId: source.id, x: 4, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.deepEqual(next.player, { worldId: target.id, x: 0, y: 2 });
  assert.deepEqual(next.worlds[root.id].blocks, root.blocks);
});

test("a crate crosses directly between adjacent worlds with facing openings", () => {
  const root = openWorld("crate-portal-root", "外层");
  const source = openWorld("crate-portal-source", "来源世界", { worldId: root.id, boxId: "crate-source-box" });
  const target = openWorld("crate-portal-target", "目标世界", { worldId: root.id, boxId: "crate-target-box" });
  root.blocks = [
    { id: "crate-source-box", kind: "world", childId: source.id, x: 2, y: 2 },
    { id: "crate-target-box", kind: "world", childId: target.id, x: 3, y: 2 },
  ];
  source.blocks = [{ id: "portal-crate", kind: "crate", x: 4, y: 2 }];
  const state: GameState = {
    worlds: { [root.id]: root, [source.id]: source, [target.id]: target },
    currentWorldId: source.id,
    player: { worldId: source.id, x: 3, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  const next = movePlayer(state, "right");
  assert.deepEqual(next.player, { worldId: source.id, x: 4, y: 2 });
  assert.equal(next.worlds[source.id].blocks.length, 0);
  assert.deepEqual(
    next.worlds[target.id].blocks.find((block) => block.id === "portal-crate"),
    { id: "portal-crate", kind: "crate", x: 0, y: 2 },
  );
});

for (const scenario of [
  { direction: "left" as const, targetBox: { x: 1, y: 2 }, sourceExit: { x: 0, y: 2 }, playerBehind: { x: 1, y: 2 }, targetEntry: { x: 4, y: 2 } },
  { direction: "down" as const, targetBox: { x: 2, y: 3 }, sourceExit: { x: 2, y: 4 }, playerBehind: { x: 2, y: 3 }, targetEntry: { x: 2, y: 0 } },
  { direction: "up" as const, targetBox: { x: 2, y: 1 }, sourceExit: { x: 2, y: 0 }, playerBehind: { x: 2, y: 1 }, targetEntry: { x: 2, y: 4 } },
]) {
  test(`a player crosses a ${scenario.direction} pair of facing world openings`, () => {
    const root = openWorld(`player-${scenario.direction}-portal-root`, "外层");
    const source = openWorld(`player-${scenario.direction}-portal-source`, "来源世界", {
      worldId: root.id,
      boxId: `player-${scenario.direction}-source-box`,
    });
    const target = openWorld(`player-${scenario.direction}-portal-target`, "目标世界", {
      worldId: root.id,
      boxId: `player-${scenario.direction}-target-box`,
    });
    root.blocks = [
      { id: `player-${scenario.direction}-source-box`, kind: "world", childId: source.id, x: 2, y: 2 },
      { id: `player-${scenario.direction}-target-box`, kind: "world", childId: target.id, ...scenario.targetBox },
    ];
    const state: GameState = {
      worlds: { [root.id]: root, [source.id]: source, [target.id]: target },
      currentWorldId: source.id,
      player: { worldId: source.id, ...scenario.sourceExit },
      moves: 0,
      complete: false,
      levelIndex: 0,
      history: [],
    };

    const next = movePlayer(state, scenario.direction);
    assert.deepEqual(next.player, { worldId: target.id, ...scenario.targetEntry });
  });

  test(`a crate crosses a ${scenario.direction} pair of facing world openings`, () => {
    const root = openWorld(`crate-${scenario.direction}-portal-root`, "外层");
    const source = openWorld(`crate-${scenario.direction}-portal-source`, "来源世界", {
      worldId: root.id,
      boxId: `crate-${scenario.direction}-source-box`,
    });
    const target = openWorld(`crate-${scenario.direction}-portal-target`, "目标世界", {
      worldId: root.id,
      boxId: `crate-${scenario.direction}-target-box`,
    });
    root.blocks = [
      { id: `crate-${scenario.direction}-source-box`, kind: "world", childId: source.id, x: 2, y: 2 },
      { id: `crate-${scenario.direction}-target-box`, kind: "world", childId: target.id, ...scenario.targetBox },
    ];
    source.blocks = [{ id: `portal-${scenario.direction}-crate`, kind: "crate", ...scenario.sourceExit }];
    const state: GameState = {
      worlds: { [root.id]: root, [source.id]: source, [target.id]: target },
      currentWorldId: source.id,
      player: { worldId: source.id, ...scenario.playerBehind },
      moves: 0,
      complete: false,
      levelIndex: 0,
      history: [],
    };

    const next = movePlayer(state, scenario.direction);
    assert.deepEqual(next.player, { worldId: source.id, ...scenario.sourceExit });
    assert.deepEqual(
      next.worlds[target.id].blocks.find((block) => block.id === `portal-${scenario.direction}-crate`),
      { id: `portal-${scenario.direction}-crate`, kind: "crate", ...scenario.targetEntry },
    );
  });
}

test("adjacent worlds do not form a passage when the receiving opening is closed", () => {
  const root = openWorld("closed-portal-root", "外层");
  const source = openWorld("closed-portal-source", "来源世界", { worldId: root.id, boxId: "closed-source-box" });
  const target = openWorld("closed-portal-target", "目标世界", { worldId: root.id, boxId: "closed-target-box" });
  root.blocks = [
    { id: "closed-source-box", kind: "world", childId: source.id, x: 2, y: 2 },
    { id: "closed-target-box", kind: "world", childId: target.id, x: 3, y: 2 },
  ];
  target.walls = [{ x: 0, y: 2 }];
  const state: GameState = {
    worlds: { [root.id]: root, [source.id]: source, [target.id]: target },
    currentWorldId: source.id,
    player: { worldId: source.id, x: 4, y: 2 },
    moves: 0,
    complete: false,
    levelIndex: 0,
    history: [],
  };

  assert.equal(movePlayer(state, "right"), state);
});

test("level 09 par matches its verified shortest solution", () => {
  const result = solve(8);
  assert.ok(result.path);
  assert.equal(result.path.length, levels[8].par);
});

test("level 09 awards 5000 points at par without changing its difficulty", () => {
  const level = levels[8];
  const result = calculateScore(level, level.par);
  assert.equal(level.difficulty, 3);
  assert.equal(result.score, 5000);
});

test("score rewards difficulty and penalizes moves over par", () => {
  const level = levels[7];
  const atPar = calculateScore(level, level.par);
  const overPar = calculateScore(level, Math.floor(level.par * 1.4));
  assert.equal(atPar.stars, 3);
  assert.ok(atPar.score > overPar.score);
  assert.equal(atPar.difficulty, level.difficulty);
  assert.equal(overPar.stars, 2);
});
