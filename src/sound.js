// 轻量合成音效（WebAudio，无音频文件依赖）
let ctx = null
let muted = false
try { muted = localStorage.getItem('chess_muted') === '1' } catch {}

export function isMuted() { return muted }
export function toggleMute() {
  muted = !muted
  try { localStorage.setItem('chess_muted', muted ? '1' : '0') } catch {}
  return muted
}

function ensureCtx() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)() } catch { return null }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function tone(freq, dur, type = 'sine', gain = 0.12, delay = 0, slideTo = 0) {
  const c = ensureCtx()
  if (!c) return
  const t0 = c.currentTime + delay
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
  g.gain.setValueAtTime(gain, t0)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(g).connect(c.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

export function play(kind) {
  if (muted) return
  switch (kind) {
    case 'move': // 落子敲击
      tone(190, 0.09, 'triangle', 0.22, 0, 120)
      break
    case 'stone':
      tone(660, 0.05, 'sine', 0.14, 0, 320)
      tone(180, 0.07, 'triangle', 0.18, 0.01, 110)
      break
    case 'capture':
      tone(150, 0.14, 'square', 0.1, 0, 80)
      tone(320, 0.08, 'triangle', 0.14, 0.02, 160)
      break
    case 'check':
      tone(520, 0.09, 'square', 0.08)
      tone(690, 0.11, 'square', 0.08, 0.1)
      break
    case 'win':
      tone(523, 0.14, 'triangle', 0.12)
      tone(659, 0.14, 'triangle', 0.12, 0.13)
      tone(784, 0.2, 'triangle', 0.12, 0.26)
      break
    case 'lose':
      tone(392, 0.16, 'triangle', 0.12)
      tone(311, 0.16, 'triangle', 0.12, 0.15)
      tone(233, 0.26, 'triangle', 0.12, 0.3)
      break
  }
}
