import './GameScreen.css';

export default function GameScreen({ gameId, onExit, children }) {
  return (
    <div className={gameId ? `game-screen scrollable-game bg-${gameId}` : 'page-screen'}>
      {gameId && onExit && <button type="button" className="game-exit" onClick={onExit} aria-label="Leave game">✕</button>}
      <div className="game-fit">{children}</div>
    </div>
  );
}
