// Sound and Desktop Notification Utility for Jainam Tours & Travels CRM

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => undefined);
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Play a crystal-clear chime alert using Web Audio API synthesis
 * Doesn't rely on external MP3s, works offline, zero network delay
 */
export function playAgentAlertSound(intensity: 'normal' | 'urgent' = 'urgent'): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (intensity === 'urgent') {
      // 3-note ascending harmonic chime: D5 (587Hz) -> A5 (880Hz) -> D6 (1174Hz)
      const notes = [
        { freq: 587.33, start: 0.0, dur: 0.22 },
        { freq: 880.0, start: 0.16, dur: 0.26 },
        { freq: 1174.66, start: 0.34, dur: 0.55 },
      ];

      notes.forEach(({ freq, start, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + start);

        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.exponentialRampToValueAtTime(0.42, now + start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + start);
        osc.stop(now + start + dur + 0.05);
      });
    } else {
      // Gentle notification tone: 659.25Hz (E5) -> 880Hz (A5)
      const notes = [
        { freq: 659.25, start: 0.0, dur: 0.2 },
        { freq: 880.0, start: 0.14, dur: 0.35 },
      ];

      notes.forEach(({ freq, start, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + start);

        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.exponentialRampToValueAtTime(0.3, now + start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + start);
        osc.stop(now + start + dur + 0.05);
      });
    }
  } catch {
    // Graceful fallback if audio is blocked by browser autoplay policy
  }
}

/**
 * Ask browser permission for desktop notifications
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return 'denied';
  if (Notification.permission === 'default') {
    return await Notification.requestPermission().catch(() => 'denied');
  }
  return Notification.permission;
}

/**
 * Show OS-level desktop notification (pops up even when Chrome is minimized or another app is open)
 */
export function showDesktopAlert(title: string, body: string, onClick?: () => void): void {
  try {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      const notif = new Notification(title, {
        body,
        icon: '/jainam-logo.png',
        badge: '/jainam-logo.png',
        tag: 'agent-request',
      });
      notif.onclick = () => {
        window.focus();
        onClick?.();
        notif.close();
      };
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().then(perm => {
        if (perm === 'granted') {
          showDesktopAlert(title, body, onClick);
        }
      });
    }
  } catch {
    // Ignore notification errors
  }
}

let titleInterval: any = null;
let originalTitle = '';

/**
 * Flash browser tab title to alert the user
 */
export function flashTabTitle(alertText: string, times: number = 8): void {
  if (typeof document === 'undefined') return;
  if (!originalTitle) originalTitle = document.title;

  if (titleInterval) clearInterval(titleInterval);

  let count = 0;
  titleInterval = setInterval(() => {
    document.title = count % 2 === 0 ? alertText : originalTitle;
    count++;
    if (count > times * 2) {
      clearInterval(titleInterval);
      document.title = originalTitle;
      titleInterval = null;
    }
  }, 1000);

  const stopFlashing = () => {
    if (titleInterval) {
      clearInterval(titleInterval);
      titleInterval = null;
    }
    if (originalTitle) {
      document.title = originalTitle;
    }
    window.removeEventListener('focus', stopFlashing);
  };
  window.addEventListener('focus', stopFlashing, { once: true });
}

