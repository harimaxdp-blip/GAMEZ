import "./InviteToast.css";

export default function InviteToast({ invites, onAccept, onDecline }) {
  if (!invites?.length) return null;

  return (
    <div className="invite-toast-stack">
      {invites.map((inv) => (
        <div key={inv.id} className="invite-toast">
          <div>
            <b>{inv.fromName}</b> invited you to <b>{inv.gameName}</b>
            <small>Room: {inv.roomId}</small>
          </div>
          <div className="toast-actions">
            <button
              type="button"
              className="accept"
              onClick={() => onAccept(inv)}
            >
              Accept & Join
            </button>
            <button
              type="button"
              className="decline"
              onClick={() => onDecline(inv)}
            >
              Decline
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}