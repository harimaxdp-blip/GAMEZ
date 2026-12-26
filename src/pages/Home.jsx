import './Home.css';
import { audio } from '../shared/audio.js';

/**
 * GAMEZ platform home: arena hero + grid of ALL games.
 * Card art is pure CSS gradient + emoji (no external images).
 * Props (unchanged + optional user): { viewMode, onViewChange,
 * searchQuery, onPlay(id), onNavigate(tab), user }
 * onPlay ids: croc | rps | runner | uno | tug | math | water |
 *             xox | four | memory | dino | cards | minis
 * (App.jsx routes rps/runner/uno/tug/math/water to the new arena
 * pages + #hash routes; croc/xox/four/memory to party rooms.)
 */
export const HOME_GAMES = [
  { id: 'croc',   name: 'Snap Bite 3D',  emoji: '🐊', info: 'Online party • 2–6 players', badge: 'HOT', c: '#2fd46b', g1: '#0d5c33', g2: '#06281a' },
  { id: 'rps',    name: 'RPS Arena',     emoji: '✊', info: 'Stone • Paper • Scissors duel', badge: 'NEW', c: '#ffc414', g1: '#7c2d12', g2: '#1c1033' },
  { id: 'runner', name: 'Metro Runner',  emoji: '🏃', info: 'Endless city runner • coins', badge: 'NEW', c: '#ff8a1f', g1: '#831843', g2: '#1e1b4b' },
  { id: 'uno',    name: 'UNO Arena',     emoji: '🃏', info: 'Colour cards • 2–4 players', badge: 'NEW', c: '#ff3b4e', g1: '#7f1d2d', g2: '#101a42' },
  { id: 'tug',    name: 'Tug of War',    emoji: '🪢', info: 'Blue vs Red • tap fast!', badge: 'NEW', c: '#2fb9ff', g1: '#7f1d1d', g2: '#0b2a5b' },
  { id: 'math',   name: 'Math Duel',     emoji: '🧮', info: 'Fastest correct answer wins', badge: 'NEW', c: '#b15cff', g1: '#3b1470', g2: '#0a1440' },
  { id: 'water',  name: 'Water Fill',    emoji: '💧', info: 'Fill to the brim — don’t overflow!', badge: 'NEW', c: '#35e0ff', g1: '#0c4a6e', g2: '#3b0f1e' },
  { id: 'xox',    name: 'XOXO',          emoji: '❌', info: 'Online • 2 players', c: '#b15cff', g1: '#2e1065', g2: '#0a1440' },
  { id: 'four',   name: 'Connect Four',  emoji: '🔴', info: 'Online • 2 players', c: '#ff4fd8', g1: '#500f3d', g2: '#101a42' },
  { id: 'memory', name: 'Memory Match',  emoji: '🧠', info: 'Online • 2–6 players', c: '#35e0ff', g1: '#164e63', g2: '#0a1440' },
  { id: 'dino',   name: 'Dino Run',      emoji: '🦖', info: 'Jump & duck • 1–2 players', c: '#2fd46b', g1: '#14532d', g2: '#0b1230' },
  { id: 'cards',  name: 'Colour Cards',  emoji: '🎴', info: 'Local cards • 2–4 players', c: '#ffc414', g1: '#713f12', g2: '#1c1033' },
  { id: 'minis',  name: 'Mini Games',    emoji: '🎲', info: 'Reaction, Snake, Mole & more', badge: '10+', c: '#2fb9ff', g1: '#123a8f', g2: '#0a1440' },
];

function GameCard({ game, onPlay }) {
  return (
    <button
      type="button"
      className="arena-card game-card"
      data-sound="select"
      style={{ '--c': game.c, '--g1': game.g1, '--g2': game.g2 }}
      onClick={() => onPlay(game.id)}
      aria-label={`Play ${game.name}`}
    >
      {game.badge && (
        <span className={`arena-badge${game.badge === 'NEW' ? ' blue' : game.badge === '10+' ? ' gold' : ''}`}>
          {game.badge}
        </span>
      )}
      <span className="art game-art" aria-hidden="true">
        <span className="emoji">{game.emoji}</span>
      </span>
      <span className="meta game-meta">
        <b>{game.name}</b>
        <small>{game.info}</small>
        <span className="play-row">
          <span className="play-pill">▶ PLAY</span>
          <small aria-hidden="true">⚔️ Arena</small>
        </span>
      </span>
    </button>
  );
}

export default function Home({
  viewMode = 'welcome', // 'welcome' | 'games'
  onViewChange,
  searchQuery = '',
  onPlay,
  onNavigate,
  user,
}) {
  const query = searchQuery.trim().toLowerCase();
  const gamesOnly = viewMode === 'games' || query.length > 0;
  const games = query
    ? HOME_GAMES.filter((g) => `${g.name} ${g.info}`.toLowerCase().includes(query))
    : HOME_GAMES;

  const scrollTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  const showGames = () => { audio.uiSelect(); onViewChange?.('games'); scrollTop(); };
  const showHome = () => { audio.uiBack(); onViewChange?.('welcome'); scrollTop(); };

  const grid = (
    <section id="popular-games" className="popular-section" aria-label="All games">
      <div className="section-header">
        <div className="section-title-wrap">
          <span className="title-accent" />
          <h2>{query ? 'Search results' : '⚔️ All Arena Games'}</h2>
          <span className="home-count">{games.length} game{games.length === 1 ? '' : 's'}</span>
        </div>
        {gamesOnly && !query && (
          <button type="button" className="view-all-btn" data-sound="back" onClick={showHome}>
            ← Back to Home
          </button>
        )}
      </div>
      {games.length === 0 ? (
        <p className="empty-state">No games found for “{searchQuery}”. Try “uno”, “runner” or “math”.</p>
      ) : (
        <div className="arena-grid games-grid">
          {games.map((g) => <GameCard key={g.id} game={g} onPlay={onPlay} />)}
        </div>
      )}
    </section>
  );

  if (gamesOnly) return <div className="gamez-home games-only-view">{grid}</div>;

  return (
    <div className="gamez-home home-only-view">
      <section className="hero-section arena-cut">
        <div className="hero-glow hero-glow-blue" aria-hidden="true" />
        <div className="hero-glow hero-glow-red" aria-hidden="true" />
        <div className="hero-content">
          <span className="hero-welcome">
            {user?.name ? `WELCOME BACK, ${user.name.split(' ')[0].toUpperCase()}` : 'WELCOME TO'}
          </span>
          <h1 className="hero-title">GAME<span className="hero-z">Z</span></h1>
          <p className="hero-tagline">Play. Compete. Win the Arena. 🏆</p>
          <p className="hero-desc">
            Fast multiplayer party games with friends — party rooms, invite
            links, live voice chat and neon arena duels on mobile &amp; PC.
          </p>
          <div className="hero-actions">
            <button type="button" className="arena-btn big" data-sound="select" onClick={showGames}>
              ▶ Get Started
            </button>
            <button type="button" className="arena-btn big red" data-sound="select" onClick={() => onPlay('croc')}>
              🐊 Play Snap Bite 3D
            </button>
            <button type="button" className="arena-btn big ghost" onClick={() => onNavigate?.('friends')}>
              👥 Invite Friends
            </button>
          </div>
          <div className="hero-chips" aria-hidden="true">
            <span className="hud-chip blue">🔵 Blue team</span>
            <span className="vs-badge hero-vs">VS</span>
            <span className="hud-chip red">🔴 Red team</span>
            <span className="hud-chip gold">🎙️ Voice chat</span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="hero-emoji gz-float">🐊</span>
          <span className="hero-emoji small e2">✊</span>
          <span className="hero-emoji small e3">🃏</span>
          <span className="hero-emoji small e4">💧</span>
          <span className="hero-emoji small e5">🏃</span>
        </div>
      </section>

      <section className="features-grid" aria-label="Quick actions">
        {[
          { title: 'Top Games', sub: 'Explore now', emoji: '🎮', c: '#b15cff', onClick: showGames },
          { title: 'Party Room', sub: 'Host Snap Bite', emoji: '🏆', c: '#35e0ff', onClick: () => onPlay('croc') },
          { title: 'Live Duels', sub: 'RPS • Math • Tug', emoji: '⚡', c: '#ff4fd8', onClick: () => onPlay('rps') },
          { title: 'Community', sub: 'Invite friends', emoji: '👥', c: '#2fd46b', onClick: () => onNavigate?.('friends') },
        ].map((f) => (
          <button
            key={f.title}
            type="button"
            className="feature-card"
            style={{ '--fc': f.c }}
            onClick={f.onClick}
          >
            <span className="feature-icon" aria-hidden="true">{f.emoji}</span>
            <b>{f.title}</b>
            <small>{f.sub} →</small>
          </button>
        ))}
      </section>

      {grid}
    </div>
  );
}
