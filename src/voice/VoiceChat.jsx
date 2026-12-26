import { useEffect, useRef, useState } from 'react';
import { createVoiceSession, VOICE_MAX_PEERS } from './voice.js';
import { audio } from '../shared/audio.js';

/**
 * VoiceChat — real WebRTC mic voice for a room (see voice.js for the
 * signaling design + limits: mesh <=6, STUN only/no TURN, HTTPS+mic
 * permission required).
 *
 * Props: { roomId, user, compact }
 *   compact = small docked panel for in-match use.
 * Joining is always an explicit tap (mic permission + autoplay rules);
 * leaving/unmounting stops the mic tracks and removes the peer doc.
 */
export default function VoiceChat({ roomId, user, compact = false }) {
  const [state, setState] = useState({ status: 'idle', muted: false, error: null, peers: [] });
  const sessionRef = useRef(null);

  useEffect(() => {
    if (!roomId || !user?.uid) return undefined;
    const session = createVoiceSession({ roomId, user, onState: setState });
    sessionRef.current = session;
    return () => { session.destroy(); sessionRef.current = null; };
  }, [roomId, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!roomId || !user?.uid) return null;
  const s = sessionRef.current;
  const joined = state.status === 'joined';
  const joining = state.status === 'joining';

  const join = () => { audio.unlock(); audio.playClick(); void s?.join(); };
  const leave = () => { audio.playClick(); void s?.leave(); };
  const toggleMute = () => { audio.playClick(); s?.toggleMuted(); };

  if (compact) {
    return (
      <section
        className="voice-panel voice-dock"
        aria-label="Voice chat"
        title={state.error?.message || 'Party voice chat'}
      >
        <span className={`voice-dock-status${joined ? ' joined' : ''}${state.status === 'error' ? ' error' : ''}`} aria-live="polite">
          {joining ? '…' : joined ? `${state.peers.length}` : state.status === 'error' ? '!' : '🎙'}
        </span>
        {!joined ? (
          <button type="button" className="voice-dock-button" disabled={joining} aria-label={state.status === 'error' ? 'Retry voice chat' : 'Join voice chat'} onClick={join}>
            {joining ? '…' : state.status === 'error' ? '↻' : 'Join'}
          </button>
        ) : (
          <>
            <div className="voice-dock-peers" aria-label={`${state.peers.length} players in voice`}>
              {state.peers.slice(0, 3).map((p) => (
                <span
                  key={p.uid}
                  className={`voice-dock-peer${p.speaking ? ' speaking' : ''}`}
                  title={`${p.name}${p.muted ? ' (muted)' : p.speaking ? ' (speaking)' : ''}`}
                >
                  {p.photo
                    ? <img src={p.photo} alt="" referrerPolicy="no-referrer" />
                    : (p.name || 'P')[0].toUpperCase()}
                </span>
              ))}
              {state.peers.length > 3 && <small>+{state.peers.length - 3}</small>}
            </div>
            <button
              type="button"
              className={`voice-dock-button${state.muted ? ' muted' : ''}`}
              aria-label={state.muted ? 'Unmute microphone' : 'Mute microphone'}
              aria-pressed={state.muted}
              onClick={toggleMute}
            >
              {state.muted ? '🔇' : '🎤'}
            </button>
            <button type="button" className="voice-dock-leave" aria-label="Leave voice chat" onClick={leave}>×</button>
          </>
        )}
        {state.error && <span className="voice-dock-error" role="alert">{state.error.message}</span>}
      </section>
    );
  }

  return (
    <section
      className="voice-panel arena-panel"
      aria-label="Voice chat"
    >
      <div className="voice-head">
        <b>🎙️ Voice chat</b>
        <span className="hud-chip blue">
          {joined ? `${state.peers.length}/${VOICE_MAX_PEERS} in voice` : `up to ${VOICE_MAX_PEERS} players`}
        </span>
        <span style={{ flex: 1 }} />
        {!joined && (
          <button type="button" className="arena-btn green" disabled={joining} onClick={join}>
            {joining ? 'Joining…' : state.status === 'error' ? 'Retry voice' : 'Join voice'}
          </button>
        )}
        {joined && (
          <>
            <button
              type="button"
              className={`arena-btn${state.muted ? ' red' : ' ghost'}`}
              aria-pressed={state.muted}
              onClick={toggleMute}
            >
              {state.muted ? '🔇 Unmute' : '🎤 Mute'}
            </button>
            <button type="button" className="arena-btn ghost" onClick={leave}>Leave</button>
          </>
        )}
      </div>

      {state.error && (
        <p className="voice-error" role="alert">{state.error.message}</p>
      )}

      {joined && (
        <div className="voice-peers">
          {state.peers.map((p) => (
            <span
              key={p.uid}
              className={`player-chip voice-peer${p.self ? ' blue' : ''}${p.speaking ? ' speaking' : ''}`}
              title={p.self ? 'You' : p.connected ? 'Connected' : 'Connecting…'}
            >
              {p.photo
                ? <img src={p.photo} alt="" referrerPolicy="no-referrer" />
                : <span className="av">{(p.name || 'P')[0]}</span>}
              <span>
                {p.name}{p.self ? ' (you)' : ''}
                <small className="mic-state">
                  {p.muted ? '🔇 muted' : p.speaking ? '🟢 speaking' : p.connected || p.self ? '🎤 live' : '⏳ connecting…'}
                </small>
              </span>
            </span>
          ))}
          {state.peers.length <= 1 && (
            <span className="voice-note">Nobody else in voice yet — friends tap “Join voice” in this room.</span>
          )}
        </div>
      )}
      {!joined && !state.error && (
        <span className="voice-note">Real mic voice with your party. Browser will ask for microphone permission.</span>
      )}
    </section>
  );
}
