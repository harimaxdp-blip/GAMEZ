import { MINIS } from "./Minis.jsx";
import "./Home.css";
import { Gamepad2, Grid3x3, CircleDot, Footprints, Layers, Turtle } from "lucide-react";

const ICONS = { croc: Turtle, xox: Grid3x3, four: CircleDot, run: Footprints, cards: Layers };

const GAMES = [
  {
    id: "croc",
    icon: "🐊",
    name: "Snap Bite 3D",
    info: "Online, 2–6 players",
    color: "#2f9e44",
  },
  {
    id: "xox",
    icon: "❌⭕",
    name: "XOXO",
    info: "Online, 2 players",
    color: "#7048e8",
  },
  {
    id: "run",
    icon: "🏃",
    name: "Metro Dash",
    info: "Co-op runner",
    color: "#e8590c",
  },
  {
    id: "cards",
    icon: "🃏",
    name: "Colour Cards (UNO style)",
    info: "2–4 players",
    color: "#e03131",
  },
  {
    id: "dino",
    icon: "🦖",
    name: "Dino Run",
    info: "1–2 players",
    color: "#495057",
  },
  { id: "four", icon: "🔴", name: "Connect Four", info: "Online, 2 players", color: "#c92a2a" },
  ...MINIS.filter(([id]) => id !== "four").map(([id, icon, name], i) => ({
    id,
    icon,
    name,
    info: i < 3 ? "2 players" : "Mini game",
    color: ["#1971c2", "#ae3ec9", "#0c8599"][i % 3],
  })),
];

export default function Home({ searchQuery = "", onPlay }) {
  const query = searchQuery.trim().toLowerCase();
  const filteredGames = query
    ? GAMES.filter(
        (g) =>
          g.name.toLowerCase().includes(query) ||
          g.info.toLowerCase().includes(query)
      )
    : GAMES;

  return (
    <section className="page home-page">
      <div className="home-header">
        <h2>Choose a game</h2>
        {query && (
          <span className="home-count">
            {filteredGames.length} result{filteredGames.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {filteredGames.length === 0 ? (
        <p className="empty-state">No games found for &quot;{searchQuery}&quot;.</p>
      ) : (
        <div className="cards">
          {filteredGames.map((game) => (
            <button
              key={game.id}
              type="button"
              className="card"
              style={{ "--c": game.color }}
              onClick={() => onPlay(game.id)}
            >
              <span className="card-icon" aria-hidden="true">
                {(() => { const I = ICONS[game.id] || Gamepad2; return <I size={52} strokeWidth={1.75} />; })()}
              </span>
              <b>{game.name}</b>
              <small>{game.info}</small>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}