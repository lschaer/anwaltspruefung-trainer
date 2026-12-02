// iOS/Safari (ab 17): Audio-Sitzung steuern. Nach Mikrofon-Nutzung leitet iOS die Ausgabe
// sonst teils auf den Hörer (sehr leise); «playback» bringt sie zurück auf den Lautsprecher.
// In anderen Browsern ohne navigator.audioSession passiert nichts.

export function setAudioSession(type) {
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession && navigator.audioSession.type !== type) {
      navigator.audioSession.type = type;
    }
  } catch {
    /* nicht unterstützt */
  }
}

/** iPhone/iPad (inkl. iPadOS, das sich als Mac ausgibt). */
export const isIOS =
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
