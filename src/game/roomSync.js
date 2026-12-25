// Same-device tab sync + chat via BroadcastChannel.
//
// Real online multiplayer (different phones/laptops) runs through
// Firestore in CrocGame.jsx (crocRooms collection) — that is the
// authoritative sync. This channel only mirrors state/chat between
// tabs of the SAME browser, which is handy for testing: open the game
// in two tabs with the same room code and they stay in sync.
//
// (The old version also had a placeholder Firebase Realtime Database
//  path with an empty URL and double-stringified payloads; removed so
//  nothing pretends to sync when it doesn't.)

export function createRoomSync({ mode, room, onState, onChat, getState }) {
  if (mode === 'local' || typeof BroadcastChannel === 'undefined') {
    return { send() {}, chat() {}, close() {} };
  }
  const bc = new BroadcastChannel(`snapbite-${room}`);
  bc.onmessage = ({ data }) => {
    if (!data) return;
    if (data.type === 'state') onState?.(data.value);
    else if (data.type === 'chat') onChat?.(data.value);
    else if (data.type === 'hello' && getState?.()) {
      bc.postMessage({ type: 'state', value: getState() });
    }
  };
  bc.postMessage({ type: 'hello' });
  return {
    send: (value) => bc.postMessage({ type: 'state', value }),
    chat: (value) => bc.postMessage({ type: 'chat', value }),
    close: () => bc.close(),
  };
}
