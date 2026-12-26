import InvitePanel from './InvitePanel.jsx';
import { audio } from '../shared/audio.js';
import './InviteFriendModal.css';
import { X } from 'lucide-react';

/**
 * InviteFriendModal — thin modal shell around InvitePanel.
 * Same props as before (GameShell.jsx): { open, onClose, user,
 * gameId, gameName, roomId, onInviteSent }.
 * The old version sent via invites.js `gameInvites`, which no screen
 * listens to; InvitePanel uses party.js sendInvite (the live
 * `invites` collection) + copy link/code + toast + sound.
 */
export default function InviteFriendModal({ open, onClose, user, gameId, gameName, roomId, onInviteSent }) {
  if (!open) return null;
  const close = () => { audio.uiBack(); onClose?.(); };
  return (
    <div className="modal-backdrop invite-backdrop" onClick={close}>
      <div
        className="modal-card invite-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Invite friends${gameName ? ` to ${gameName}` : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="invite-head">
          <h3>Invite Friends{gameName ? ` to ${gameName}` : ''}</h3>
          <button type="button" className="arena-btn ghost" data-sound="back" onClick={close} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <InvitePanel
          user={user}
          roomId={roomId}
          gameId={gameId}
          gameName={gameName}
          onInviteSent={onInviteSent}
        />
      </div>
    </div>
  );
}
