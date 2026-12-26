import { useMemo, useState } from "react";
import InviteFriendModal from "./InviteFriendModal.jsx";

export default function GameShell({
  user,
  gameId,
  gameName,
  roomId,
  onHome,
  children,
}) {
  const [inviteOpen, setInviteOpen] = useState(false);

  const activeRoomId = useMemo(
    () =>
      roomId ||
      new URLSearchParams(window.location.search).get("room") ||
      `${gameId}_${(user?.uid || "guest").slice(0, 6)}`,
    [roomId, gameId, user?.uid]
  );

  return (
    <div className="page game-shell">
      <div className="game-topbar">
        <button type="button" className="home-btn" onClick={onHome}>
          🏠 Home
        </button>
        <h3>{gameName}</h3>
        <button
          type="button"
          className="invite-btn"
          onClick={() => setInviteOpen(true)}
        >
          ✉️ Invite
        </button>
      </div>

      {children}

      <InviteFriendModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        user={user}
        gameId={gameId}
        gameName={gameName}
        roomId={activeRoomId}
      />
    </div>
  );
}