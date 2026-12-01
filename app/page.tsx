"use client";

import { useEffect, useMemo, useReducer, useState } from "react";
import type { CSSProperties } from "react";
import {
  blockAt,
  calculateScore,
  createState,
  directionLabel,
  getTrail,
  isWall,
  levels,
  pos,
  reducer,
  samePos,
} from "./game-engine";
import type { Direction, GameState, Level, Player, World } from "./game-engine";

type BestScores = Record<string, number>;

function MiniWorld({ world, player }: { world: World; player: Player }) {
  const cells = Array.from({ length: world.width * world.height }, (_, index) => {
    const x = index % world.width;
    const y = Math.floor(index / world.width);
    const block = blockAt(world, x, y);
    const classNames = ["mini-cell"];
    if (isWall(world, x, y)) classNames.push("mini-wall");
    if (world.goals.some((goal) => samePos(goal, pos(x, y)))) classNames.push("mini-goal");
    if (block?.kind === "crate") classNames.push("mini-crate");
    if (block?.kind === "world") classNames.push("mini-world");
    if (player.worldId === world.id && player.x === x && player.y === y) classNames.push("mini-player");
    return <span className={classNames.join(" ")} key={`${x}-${y}`} />;
  });

  return (
    <span className="mini-grid" style={{ "--mini-cols": world.width } as CSSProperties} aria-hidden="true">
      {cells}
    </span>
  );
}

function PlayerFace({ small = false }: { small?: boolean }) {
  return (
    <span className={small ? "player-face small" : "player-face"} aria-hidden="true">
      <i /><i />
    </span>
  );
}

function SpeakerAvatar({ speaker }: { speaker: "player" | "crate" | "world" }) {
  if (speaker === "player") return <PlayerFace small />;
  if (speaker === "crate") return <span className="bubble-crate" aria-hidden="true"><i /></span>;
  return <span className="bubble-world" aria-hidden="true"><i /><i /><i /></span>;
}

function Difficulty({ value }: { value: number }) {
  return (
    <span className="difficulty" aria-label={`难度 ${value} 级`}>
      {Array.from({ length: 5 }, (_, index) => <i className={index < value ? "filled" : ""} key={index} />)}
    </span>
  );
}

function GameBoard({ state }: { state: GameState }) {
  const world = state.worlds[state.currentWorldId];
  const cells = Array.from({ length: world.width * world.height }, (_, index) => {
    const x = index % world.width;
    const y = Math.floor(index / world.width);
    const wall = isWall(world, x, y);
    const goal = world.goals.some((candidate) => candidate.x === x && candidate.y === y);
    const block = blockAt(world, x, y);
    const hasPlayer = state.player.worldId === world.id && state.player.x === x && state.player.y === y;
    const labelParts = [`第 ${y + 1} 行，第 ${x + 1} 列`];
    if (wall) labelParts.push("墙");
    if (goal) labelParts.push("锚点");
    if (block?.kind === "crate") labelParts.push("能量块");
    if (block?.kind === "world") labelParts.push("世界箱");
    if (hasPlayer) labelParts.push("你的位置");

    return (
      <div className={`cell${wall ? " wall" : ""}${goal ? " goal" : ""}`} role="gridcell" aria-label={labelParts.join("，")} key={`${x}-${y}`}>
        {goal && <span className="goal-mark" aria-hidden="true" />}
        {block?.kind === "crate" && <span className={`crate${goal ? " docked" : ""}`} aria-hidden="true"><span /></span>}
        {block?.kind === "world" && block.childId && (
          <span className="world-block" aria-hidden="true"><MiniWorld world={state.worlds[block.childId]} player={state.player} /></span>
        )}
        {hasPlayer && <PlayerFace />}
      </div>
    );
  });

  return (
    <div className="board-shell" key={world.id}>
      <div className="game-board" role="grid" aria-label={`${world.name}，${world.width} 列 ${world.height} 行`} style={{ "--cols": world.width, "--rows": world.height } as CSSProperties}>
        {cells}
      </div>
    </div>
  );
}

function ArrowIcon({ direction }: { direction: Direction }) {
  return <span aria-hidden="true">{direction === "up" ? "↑" : direction === "down" ? "↓" : direction === "left" ? "←" : "→"}</span>;
}

function ScoreSummary({ level, moves, best }: { level: Level; moves: number; best?: number }) {
  const result = calculateScore(level, moves);
  return (
    <div className="score-summary">
      <div><span>{result.score.toLocaleString("zh-CN")}</span><small>当前得分</small></div>
      <div><span>{best?.toLocaleString("zh-CN") ?? "—"}</span><small>本机最佳</small></div>
      <div><span>{level.par}</span><small>参考步数</small></div>
    </div>
  );
}

export default function Home() {
  const [state, dispatch] = useReducer(reducer, 0, createState);
  const [unlocked, setUnlocked] = useState(0);
  const [bestScores, setBestScores] = useState<BestScores>({});
  const [tutorialIndex, setTutorialIndex] = useState(0);
  const level = levels[state.levelIndex];
  const trail = useMemo(() => getTrail(state.worlds, state.currentWorldId), [state.worlds, state.currentWorldId]);
  const score = calculateScore(level, state.moves);
  const tutorial = level.tutorial?.[tutorialIndex];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = Number(window.localStorage.getItem("recursive-fold-unlocked") ?? "0");
      if (Number.isFinite(saved)) setUnlocked(Math.min(Math.max(saved, 0), levels.length - 1));
      try {
        const storedScores = JSON.parse(window.localStorage.getItem("recursive-fold-best-scores") ?? "{}");
        if (storedScores && typeof storedScores === "object") setBestScores(storedScores);
      } catch {
        setBestScores({});
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!state.complete) return;
    const timer = window.setTimeout(() => {
      setUnlocked((current) => {
        const nextUnlocked = Math.min(levels.length - 1, Math.max(current, state.levelIndex + 1));
        window.localStorage.setItem("recursive-fold-unlocked", String(nextUnlocked));
        return nextUnlocked;
      });

      const result = calculateScore(level, state.moves);
      setBestScores((current) => {
        if ((current[level.id] ?? 0) >= result.score) return current;
        const updated = { ...current, [level.id]: result.score };
        window.localStorage.setItem("recursive-fold-best-scores", JSON.stringify(updated));
        return updated;
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [state.complete, state.levelIndex, state.moves, level]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const keyMap: Record<string, Direction | undefined> = {
        ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down",
        ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
      };
      const direction = keyMap[event.key];
      if (direction) {
        event.preventDefault();
        dispatch({ type: "move", direction });
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        dispatch({ type: "undo" });
      } else if (event.key.toLowerCase() === "r") {
        dispatch({ type: "restart" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const loadLevel = (index: number) => {
    if (index <= unlocked) {
      setTutorialIndex(0);
      dispatch({ type: "load", levelIndex: index });
    }
  };

  const nextTutorial = () => {
    const count = level.tutorial?.length ?? 0;
    setTutorialIndex((current) => current + 1 >= count ? count : current + 1);
  };

  return (
    <main className="site-shell">
      <header className="topbar">
        <a className="brand" href="#game" aria-label="折界，返回游戏">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span><strong>折界</strong><small>RECURSIVE FOLD</small></span>
        </a>
        <div className="header-status">
          <span><i /> 本机自动保存</span>
          <b>{state.levelIndex + 1} / {levels.length}</b>
        </div>
      </header>

      <section className="game-layout" id="game">
        <aside className="level-rail" aria-label="游戏菜单">
          <div className="rail-heading">
            <p className="eyebrow">关卡选择</p>
            <span>{unlocked + 1} / {levels.length} 已解锁</span>
          </div>
          <nav aria-label="关卡选项">
            {levels.map((item, index) => {
              const available = index <= unlocked;
              const active = index === state.levelIndex;
              return (
                <button type="button" className={active ? "active" : ""} disabled={!available} onClick={() => loadLevel(index)} aria-current={active ? "step" : undefined} key={item.id}>
                  <span className="level-number">{item.number}</span>
                  <span className="level-copy"><strong>{available ? item.title : "未解锁"}</strong><Difficulty value={item.difficulty} /></span>
                  <span className="level-best">{bestScores[item.id] ? bestScores[item.id].toLocaleString("zh-CN") : index < unlocked ? "完成" : "—"}</span>
                </button>
              );
            })}
          </nav>

          <div className="rail-actions">
            <button type="button" disabled={!state.history.length} onClick={() => dispatch({ type: "undo" })}><span>↶</span><b>撤销</b></button>
            <button type="button" onClick={() => dispatch({ type: "restart" })}><span>↻</span><b>重开</b></button>
          </div>

          <div className="dpad compact" aria-label="方向控制">
            <button className="up" type="button" onClick={() => dispatch({ type: "move", direction: "up" })} aria-label={`向${directionLabel.up}移动`}><ArrowIcon direction="up" /></button>
            <button className="left" type="button" onClick={() => dispatch({ type: "move", direction: "left" })} aria-label={`向${directionLabel.left}移动`}><ArrowIcon direction="left" /></button>
            <span className="dpad-center" aria-hidden="true"><PlayerFace small /></span>
            <button className="right" type="button" onClick={() => dispatch({ type: "move", direction: "right" })} aria-label={`向${directionLabel.right}移动`}><ArrowIcon direction="right" /></button>
            <button className="down" type="button" onClick={() => dispatch({ type: "move", direction: "down" })} aria-label={`向${directionLabel.down}移动`}><ArrowIcon direction="down" /></button>
          </div>
          <p className="keyboard-note"><kbd>↑ ↓ ← →</kbd> 或 <kbd>W A S D</kbd></p>
        </aside>

        <section className="play-area">
          <div className="level-heading">
            <div>
              <p className="eyebrow">关卡 {level.number}</p>
              <h1>{level.title}</h1>
              <p>{level.subtitle}</p>
            </div>
            <div className="heading-metrics">
              <div><span>{String(state.moves).padStart(2, "0")}</span><small>步数</small></div>
              <div><span>{score.score.toLocaleString("zh-CN")}</span><small>得分</small></div>
            </div>
          </div>

          <div className="level-meta"><Difficulty value={level.difficulty} /><span>参考 {level.par} 步</span></div>

          <div className="world-trail" aria-label="当前空间层级">
            {trail.map((item, index) => <span key={item.id} className={index === trail.length - 1 ? "current" : ""}>{item.name}{index < trail.length - 1 && <i>›</i>}</span>)}
          </div>

          {tutorial && (
            <div className="tutorial-bubble" role="note">
              <SpeakerAvatar speaker={tutorial.speaker} />
              <p>{tutorial.text}</p>
              <button type="button" onClick={nextTutorial}>{tutorialIndex + 1 < (level.tutorial?.length ?? 0) ? "下一条" : "知道了"}</button>
            </div>
          )}

          <GameBoard state={state} />

          <div className="hint-row"><span className="hint-index">提示</span><p>{level.hint}</p></div>

          {state.complete && (
            <div className="completion-card" role="status">
              <div className="complete-title"><span>关卡完成</span><strong>{level.title}</strong></div>
              <div className="stars" aria-label={`${score.stars} 星`}>{"★".repeat(score.stars)}{"☆".repeat(3 - score.stars)}</div>
              <ScoreSummary level={level} moves={state.moves} best={Math.max(bestScores[level.id] ?? 0, score.score)} />
              {state.levelIndex < levels.length - 1 ? (
                <button className="next-level" type="button" onClick={() => loadLevel(state.levelIndex + 1)}>下一关 <span>→</span></button>
              ) : (
                <button className="next-level" type="button" onClick={() => loadLevel(0)}>再次挑战 <span>↺</span></button>
              )}
            </div>
          )}
        </section>
      </section>

      <footer><p>原创递归空间解谜 · 0.3.0</p><p>分数与进度仅保存在当前设备</p></footer>
    </main>
  );
}
