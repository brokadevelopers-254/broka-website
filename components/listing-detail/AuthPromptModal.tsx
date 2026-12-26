"use client";

import { ArrowRight, Camera, Lock, Smartphone, UserPlus } from "lucide-react";
import { ModalShell } from "./ModalShell";

/** Port of _AuthPromptSheet in flutter_app/lib/utils/auth_gate.dart. */
export function AuthPromptModal({
  reason,
  onContinue,
  onClose,
}: {
  reason: string;
  onContinue: () => void;
  onClose: () => void;
}) {
  return (
    <ModalShell label={`Create a free account ${reason}`} onClose={onClose} testId="auth-prompt-sheet" className="ld-auth-prompt">
      <div className="ld-auth-prompt-head">
        <span className="ld-auth-prompt-badge" aria-hidden="true">
          <UserPlus size={27} />
        </span>
        <h2 className="ld-auth-prompt-title">
          Create a free account <span>{reason}</span>
        </h2>
      </div>
      <p className="ld-auth-prompt-sub">Takes less than a minute. All it needs:</p>
      <div className="ld-auth-prompt-chips">
        <span><Smartphone size={13} aria-hidden="true" /> Your phone number</span>
        <span><Camera size={13} aria-hidden="true" /> A photo</span>
        <span><Lock size={13} aria-hidden="true" /> A password</span>
      </div>
      <button type="button" className="ld-primary-btn ld-auth-prompt-continue" data-testid="auth-gate-continue" onClick={onContinue} data-autofocus>
        Continue <ArrowRight size={19} aria-hidden="true" />
      </button>
      <button type="button" className="ld-text-btn ld-auth-prompt-later" data-testid="auth-gate-not-now" onClick={onClose}>
        Not now
      </button>
    </ModalShell>
  );
}
