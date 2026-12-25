import { useEffect, useRef, useState } from 'react';
import { createVoiceSession, VOICE_MAX_PEERS } from './voice.js';
import { audio } from '../game/audio.js';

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

  const join = () => { audio.unlock(); audio.join(); void s?.join(); };
  const leave = () => { audio.leave(); void s?.leave(); };
  const toggleMute = () => { audio.uiClick(); s?.toggleMuted(); };

  return (
    <section
      className={`voice-panel arena-panel${compact ? ' voice-dock' : ''}`}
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
