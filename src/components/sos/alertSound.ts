// Alert tone for new SOS alerts, generated with Web Audio (no sound file). Browsers block audio until the user has
// interacted with the page, so the page calls unlockAlertSound() from its first click or key press.
const SOUND_KEY = 'safegate.sos.sound';

/** Sound is on unless the admin turned it off on this browser. */
export function readSoundPref(): boolean {
  try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; }
}
export function writeSoundPref(on: boolean) {
  try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* storage unavailable: preference lasts this visit */ }
}

let audio: AudioContext | null = null;

/** Call from a user gesture (click, key press). Safe to call repeatedly and where Web Audio is missing. */
export function unlockAlertSound() {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
}

/** Plays three short tones. Returns false when the browser has not allowed audio yet. */
export function playAlertSound(): boolean {
  if (!audio || audio.state !== 'running') return false;
  const start = audio.currentTime;
  for (let i = 0; i < 3; i++) {
    const at = start + i * 0.35;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'square';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.2, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + 0.26);
  }
  return true;
}
