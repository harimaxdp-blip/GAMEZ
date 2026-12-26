import { useState, useEffect, useMemo } from "react";
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import "./Friends.css";

export default function Friends({ user }) {
  const [tab, setTab] = useState("discover");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [allUsers, setAllUsers] = useState([]);
  const [friendIds, setFriendIds] = useState([]);
  const [incomingIds, setIncomingIds] = useState([]);
  const [sentIds, setSentIds] = useState([]);

  const myId = user?.uid;

  useEffect(() => {
    if (!myId) return;

    setLoading(true);
    setError("");

    const unsubUsers = onSnapshot(
      collection(db, "users"),
      (snap) => {
        setAllUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("users snapshot error:", err);
        setError(err?.message || "Failed to read users collection.");
        setLoading(false);
      }
    );

    const unsubFriends = onSnapshot(
      collection(db, "users", myId, "friends"),
      (snap) => setFriendIds(snap.docs.map((d) => d.id)),
      (err) => console.error("friends snapshot error:", err)
    );

    const unsubIncoming = onSnapshot(
      collection(db, "users", myId, "incomingRequests"),
      (snap) => setIncomingIds(snap.docs.map((d) => d.id)),
      (err) => console.error("incomingRequests snapshot error:", err)
    );

    const unsubSent = onSnapshot(
      collection(db, "users", myId, "sentRequests"),
      (snap) => setSentIds(snap.docs.map((d) => d.id)),
      (err) => console.error("sentRequests snapshot error:", err)
    );

    return () => {
      unsubUsers();
      unsubFriends();
      unsubIncoming();
      unsubSent();
    };
  }, [myId]);

  const otherUsers = useMemo(
    () => allUsers.filter((p) => p.id !== myId),
    [allUsers, myId]
  );

  const filterByQuery = (list) => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        (p.name || "").toLowerCase().includes(q) ||
        (p.email || "").toLowerCase().includes(q)
    );
  };

  const friendsList = filterByQuery(
    otherUsers.filter((p) => friendIds.includes(p.id))
  );
  const incomingList = filterByQuery(
    otherUsers.filter((p) => incomingIds.includes(p.id))
  );
  const discoverList = filterByQuery(
    otherUsers.filter(
      (p) => !friendIds.includes(p.id) && !incomingIds.includes(p.id)
    )
  );

  const sendRequest = async (targetId) => {
    if (!myId || !targetId) return;
    await Promise.all([
      setDoc(doc(db, "users", myId, "sentRequests", targetId), {
        createdAt: serverTimestamp(),
      }),
      setDoc(doc(db, "users", targetId, "incomingRequests", myId), {
        createdAt: serverTimestamp(),
      }),
    ]);
  };

  const cancelRequest = async (targetId) => {
    if (!myId || !targetId) return;
    await Promise.all([
      deleteDoc(doc(db, "users", myId, "sentRequests", targetId)),
      deleteDoc(doc(db, "users", targetId, "incomingRequests", myId)),
    ]);
  };

  const acceptRequest = async (requesterId) => {
    if (!myId || !requesterId) return;
    await Promise.all([
      deleteDoc(doc(db, "users", myId, "incomingRequests", requesterId)),
      deleteDoc(doc(db, "users", requesterId, "sentRequests", myId)),
      setDoc(doc(db, "users", myId, "friends", requesterId), {
        since: serverTimestamp(),
      }),
      setDoc(doc(db, "users", requesterId, "friends", myId), {
        since: serverTimestamp(),
      }),
    ]);
  };

  const declineRequest = async (requesterId) => {
    if (!myId || !requesterId) return;
    await Promise.all([
      deleteDoc(doc(db, "users", myId, "incomingRequests", requesterId)),
      deleteDoc(doc(db, "users", requesterId, "sentRequests", myId)),
    ]);
  };

  const removeFriend = async (targetId) => {
    if (!myId || !targetId) return;
    await Promise.all([
      deleteDoc(doc(db, "users", myId, "friends", targetId)),
      deleteDoc(doc(db, "users", targetId, "friends", myId)),
    ]);
  };

  const renderAvatar = (player) => {
    const label = player.name || player.email || "P";
    const letter = label[0].toUpperCase();
    return (
      <div className="friend-avatar-wrap">
        {player.photo ? (
          <img
            src={player.photo}
            alt={player.name || "Player"}
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="friend-avatar">{letter}</span>
        )}
        <span
          className={`status-dot ${player.online ? "online" : "offline"}`}
        />
      </div>
    );
  };

  if (!myId) {
    return (
      <div className="page friends-page">
        <p className="empty-msg">Sign in to view players and friends.</p>
      </div>
    );
  }

  return (
    <div className="page friends-page">
      <div className="friends-header">
        <h2>Friends & Players</h2>
        <div className="friends-search">
          <span>🔍</span>
          <input
            type="text"
            placeholder="Search by name or email..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear">
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="friends-tabs">
        <button
          type="button"
          className={tab === "friends" ? "active" : ""}
          onClick={() => setTab("friends")}
        >
          My Friends ({friendsList.length})
        </button>
        <button
          type="button"
          className={tab === "requests" ? "active" : ""}
          onClick={() => setTab("requests")}
        >
          Requests ({incomingList.length})
        </button>
        <button
          type="button"
          className={tab === "discover" ? "active" : ""}
          onClick={() => setTab("discover")}
        >
          Add Friends ({discoverList.length})
        </button>
      </div>

      {error && <p className="error-msg">{error}</p>}

      {loading ? (
        <p className="empty-msg">Loading players...</p>
      ) : (
        <>
          {tab === "friends" && (
            <div className="friends-list">
              {friendsList.length === 0 ? (
                <p className="empty-msg">
                  No friends yet. Go to &quot;Add Friends&quot; to connect!
                </p>
              ) : (
                friendsList.map((player) => (
                  <div key={player.id} className="friend-card">
                    <div className="friend-info">
                      {renderAvatar(player)}
                      <div>
                        <b>{player.name || "Player"}</b>
                        <small>
                          {player.online ? "Online" : "Offline"} • {player.email}
                        </small>
                      </div>
                    </div>
                    <div className="friend-actions">
                      <button
                        type="button"
                        className="btn-danger"
                        onClick={() => removeFriend(player.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "requests" && (
            <div className="friends-list">
              {incomingList.length === 0 ? (
                <p className="empty-msg">No pending friend requests.</p>
              ) : (
                incomingList.map((player) => (
                  <div key={player.id} className="friend-card">
                    <div className="friend-info">
                      {renderAvatar(player)}
                      <div>
                        <b>{player.name || "Player"}</b>
                        <small>{player.email}</small>
                      </div>
                    </div>
                    <div className="friend-actions">
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => acceptRequest(player.id)}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => declineRequest(player.id)}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "discover" && (
            <div className="friends-list">
              {discoverList.length === 0 ? (
                <p className="empty-msg">
                  No other players found. (Total users in Firestore: {allUsers.length})
                </p>
              ) : (
                discoverList.map((player) => {
                  const isSent = sentIds.includes(player.id);
                  return (
                    <div key={player.id} className="friend-card">
                      <div className="friend-info">
                        {renderAvatar(player)}
                        <div>
                          <b>{player.name || "Player"}</b>
                          <small>
                            {player.online ? "Online" : "Offline"} • {player.email}
                          </small>
                        </div>
                      </div>
                      <div className="friend-actions">
                        {isSent ? (
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => cancelRequest(player.id)}
                          >
                            Request Sent (Cancel)
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => sendRequest(player.id)}
                          >
                            + Add Friend
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}