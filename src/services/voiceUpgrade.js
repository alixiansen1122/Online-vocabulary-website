// Run only after reading this account's authoritative state. Guest backups
// and local defaults must never decide whether an account saw the notice.
export function upgradeWordVoices(state) {
  if (state.ledaNotice) return state;
  return { ...state, usWordVoice: "leda", ukWordVoice: "leda", ledaNotice: 1 };
}
