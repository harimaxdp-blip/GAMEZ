import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { sendGameInvite } from "../invites";
import "./InviteFriendModal.css";

export default function InviteFriendModal({
  open,
  onClose,
  user,
  gameId,
  gameName,
  roomId,
  onInviteSent,
}) {
  const [friends, setFriends] = useState([]);
  const [sentMap, setSentMap] = useState({});
  const [sendingId, setSendingId] = useState("");

  useEffect(() => {
    if (!open || !user?.uid) return;

    let usersMap = new Map();
    let friendIds = [];

    const rebuild = () => {
      const list = friendIds
        .map((id) => usersMap.get(id))
        .filter(Boolean);
      setFriends(list);
    };

    const unsubUsers = onSnapshot(collection(db, "users"), (snap) => {
      usersMap = new Map(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
      rebuild();
    });

    const unsubFriends = onSnapshot(
      collection(db, "users", user.uid, "friends"),
      (snap) => {
        friendIds = snap.docs.map((d) => d.id);
        rebuild();
      }
    );

    return () => {
      unsubUsers();
      unsubFriends();
    };
  }, [open, user?.uid]);

  if (!open) return null;

  const handleInvite = async (friend) => {
    setSendingId(friend.id);
    try {
      await sendGameInvite({
        fromUser: user,
        toFriend: friend,
        gameId,
        gameName,
        roomId,
      });
      setSentMap((prev) => ({ ...prev, [friend.id]: true }));
      onInviteSent?.(friend);
    } finally {
      setSendingId("");
    }
  };

  return (
    <div className="invite-backdrop" onClick={onClose}>
      <div className="invite-modal" onClick={(e) => e.stopPropagation()}>
        <div className="invite-head">
          <h3>Invite Friends to {gameName}</h3>
          <button type="button" onClick={onClose}>✕</button>
        </div>

        <p className="invite-room">Room: <code>{roomId}</code></p>

        {friends.length === 0 ? (
          <p className="invite-empty">
            Friends யாரும் இல்லை. முதல்ல Friends page-ல Add Request கொடுத்து Accept பண்ணுங்க.
          </p>
        ) : (
          <div className="invite-list">
            {friends.map((friend) => {
              const alreadySent = !!sentMap[friend.id];
              return (
                <div key={friend.id} className="invite-row">
                  <div>
                    <b>{friend.name || "Player"}</b>
                    <small>
                      {friend.online ? "🟢 Online" : "⚪ Offline"} • {friend.email}
                    </small>
                  </div>
                  <button
                    type="button"
                    disabled={alreadySent || sendingId === friend.id}
                    onClick={() => handleInvite(friend)}
                  >
                    {alreadySent
                      ? "Invited ✓"
                      : sendingId === friend.id
                      ? "Sending..."
                      : "Invite"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}