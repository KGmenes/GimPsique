/**
 * Áudio calmo e opcional para os jogos do Cantinho Lúdico.
 * Sempre desligado por padrão (regra obrigatória da skill jogos-gimpsique).
 * Só emite notas suaves (sine wave em volume bem baixo) quando o adulto liga o som.
 */

let sharedAudioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx()
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

function playSoftNote(freq: number, startDelaySec: number, durationSec: number, peakGain = 0.05) {
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime + startDelaySec
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = 'sine'
  osc.frequency.setValueAtTime(freq, now)

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.03)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + durationSec + 0.02)
}

export function playCalmSuccessChime(soundEnabled: boolean) {
  if (!soundEnabled) return
  playSoftNote(523.25, 0, 0.22, 0.045) // C5 suave
  playSoftNote(659.25, 0.12, 0.28, 0.045) // E5 suave
}

export function playCalmTapTone(soundEnabled: boolean) {
  if (!soundEnabled) return
  playSoftNote(440, 0, 0.12, 0.03) // A4 bem suave
}

export function playCalmCelebrationChime(soundEnabled: boolean) {
  if (!soundEnabled) return
  playSoftNote(523.25, 0, 0.22, 0.045) // C5
  playSoftNote(659.25, 0.14, 0.22, 0.045) // E5
  playSoftNote(783.99, 0.28, 0.38, 0.05) // G5
}
