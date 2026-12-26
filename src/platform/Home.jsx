import { memo } from 'react';
import { Users, Swords, Gamepad2, Trophy, Wifi, Smartphone, Sparkles, ArrowLeft, Mic } from 'lucide-react';
import { gameIcon } from './gameIcons.js';
import { GAME_REGISTRY, localSublabel } from './registry.js';
import { audio } from '../shared/audio.js';

// Home + Games list. Every game has exactly TWO clear options:
//   Local Multiplayer  -> onPlay(id)  (same-device / vs bot, starts now)
//   Online Multiplayer -> onHost(id)  (lobby: host a room or join by code)
// Tapping the card art does the same as "Online Multiplayer" (labelled so).
// onPrefetch(id) warms the game's lazy chunk on hover/focus (zero delay).
// Leaving a game returns here at the same scroll position (App.jsx).
const GameCard = memo(function GameCard({ g, highlight, onPlay, onHost, onPrefetch }) {
  const Icon = gameIcon(g);
  const warm = () => onPrefetch?.(g.id);
  return (
    <article
      id={`game-card-${g.id}`}
      className={`gz-card${highlight ? ' highlight' : ''}`}
      style={{ '--c': g.color }}
      onPointerEnter={warm}
      onFocus={warm}
    >
      <button
        type="button"
        className="gz-card-art"
        data-sound="select"
        onClick={() => onHost(g.id)}
        aria-label={`${g.name} — Online Multiplayer lobby`}
        title={`${g.name} — Online Multiplayer`}
      >
        <img src={g.bg} alt="" loading="lazy" draggable={false} />
        <span className="gz-card-shade" />
        {g.badge && <span className="gz-badge-chip">{g.badge}</span>}
        <span className="gz-card-online-chip"><Wifi size={13} /> Online</span>
        <span className="gz-card-icon"><Icon size={20} /></span>
      </button>
      <div className="gz-card-meta">
        <b>{g.name}</b>
        <small>{g.info}</small>
        <span className="gz-card-tags">
          <span><Users size={13} /> {g.players} players</span>
        </span>
        <span className="gz-card-actions">
          <button type="button" className="gz-btn play gz-mode-btn" data-sound="select" onClick={() => onPlay(g.id)}>
            <span className="gz-mode-title"><Smartphone size={16} /> Local Multiplayer</span>
            <small>{localSublabel(g)}</small>
          </button>
          <button type="button" className="gz-btn host gz-mode-btn" data-sound="select" onClick={() => onHost(g.id)}>
            <span className="gz-mode-title"><Wifi size={16} /> Online</span>
            <small>host / join room</small>
          </button>
        </span>
      </div>
    </article>
  );
});

export default function Home({ viewMode = 'welcome', onViewChange, searchQuery = '', onPlay, onHost, onPrefetch, onNavigate, user, highlightId }) {
  const query = searchQuery.trim().toLowerCase();
  const gamesOnly = viewMode === 'games' || query.length > 0;
  const games = query
    ? GAME_REGISTRY.filter((g) => `${g.name} ${g.info}`.toLowerCase().includes(query))
    : GAME_REGISTRY;

  const showGames = () => { audio.uiSelect(); onViewChange?.('games'); window.scrollTo({ top: 0 }); };
  const showHome = () => { audio.uiBack(); onViewChange?.('welcome'); window.scrollTo({ top: 0 }); };

  const grid = (
    <section id="popular-games" className="gz-section" aria-label="All games">
      <div className="gz-section-head">
        <h2><Swords size={22} /> {query ? 'Search results' : 'All Games'}</h2>
        <span className="gz-count">{games.length} games</span>
        {gamesOnly && !query && (
          <button type="button" className="gz-btn ghost small" data-sound="back" onClick={showHome}>
            <ArrowLeft size={16} /> Home
          </button>
        )}
      </div>
      {games.length === 0 ? (
        <p className="gz-empty">No games found for "{searchQuery}". Try "uno", "runner" or "math".</p>
      ) : (
        <div className="gz-grid">
          {games.map((g) => (
            <GameCard key={g.id} g={g} highlight={highlightId === g.id}
              onPlay={onPlay} onHost={onHost} onPrefetch={onPrefetch} />
          ))}
        </div>
      )}
    </section>
  );

  if (gamesOnly) return <div className="gz-home">{grid}</div>;

  return (
    <div className="gz-home">
      <section className="gz-hero" style={{ backgroundImage: "url('images/games/home-bg.jpg')" }}>
        <div className="gz-hero-shade" />
        <div className="gz-hero-content">
          <span className="gz-hero-welcome">
            <Sparkles size={15} /> {user?.name ? `WELCOME BACK, ${user.name.split(' ')[0].toUpperCase()}` : 'WELCOME TO'}
          </span>
          <h1>GAME<span>Z</span></h1>
          <p className="gz-hero-tag">Play. Compete. Win the Arena.</p>
          <p className="gz-hero-desc">
            Multiplayer party games with friends — play Local Multiplayer on this
            device, or Online Multiplayer in a room with an invite link and voice
            chat. Phone, laptop, ella screen-um ready.
          </p>
          <div className="gz-hero-actions">
            <button type="button" className="gz-btn play big" data-sound="select" onClick={showGames}>
              <Gamepad2 size={20} /> All Games
            </button>
            <button type="button" className="gz-btn host big" data-sound="select"
              onPointerEnter={() => onPrefetch?.('croc')} onFocus={() => onPrefetch?.('croc')}
              onClick={() => onHost('croc')}>
              <Wifi size={20} /> Online Multiplayer: Snap Bite 3D
            </button>
            <button type="button" className="gz-btn ghost big" onClick={() => onNavigate?.('friends')}>
              <Users size={20} /> Invite Friends
            </button>
          </div>
          <div className="gz-hero-chips">
            <span><Wifi size={14} /> Online Multiplayer rooms</span>
            <span><Smartphone size={14} /> Local Multiplayer</span>
            <span><Mic size={14} /> Voice chat</span>
            <span><Trophy size={14} /> 13 games</span>
          </div>
        </div>
      </section>
      {grid}
    </div>
  );
}
