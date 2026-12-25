// To sync across devices, paste your Firebase Realtime Database URL here.
// Test rules: { "rules": { "rooms": { ".read": true, ".write": true } } }
export const FIREBASE_URL = '';

export function createRoomSync({ mode, room, onState, onChat, getState }) {
  if (mode === 'local') return { send() {}, chat() {}, close() {} };
  if (FIREBASE_URL) {
    const base = `${FIREBASE_URL.replace(/\/$/, '')}/rooms/${room}`;
    const listen = (key, cb) => {
      const es = new EventSource(`${base}/${key}.json`);
      es.addEventListener('put', (e) => {
        const { path, data } = JSON.parse(e.data);
        if (path === '/' && data) cb(JSON.parse(data));
      });
      return es;
    };
    const put = (key, v) => fetch(`${base}/${key}.json`, { method: 'PUT', body: JSON.stringify(JSON.stringify(v)) }).catch(console.error);
    const streams = [listen('state', onState), listen('chat', onChat)];
    return { send: (s) => put('state', s), chat: (m) => put('chat', m), close: () => streams.forEach((s) => s.close()) };
  }
  const bc = new BroadcastChannel(`snapbite-${room}`);
  bc.onmessage = ({ data }) => {
    if (data.type === 'state') onState(data.value);
    if (data.type === 'chat') onChat(data.value);
    if (data.type === 'hello' && getState()) bc.postMessage({ type: 'state', value: getState() });
  };
  bc.postMessage({ type: 'hello' });
  return {
    send: (value) => bc.postMessage({ type: 'state', value }),
    chat: (value) => bc.postMessage({ type: 'chat', value }),
    close: () => bc.close(),
  };
}
