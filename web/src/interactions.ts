import type { Soundscape } from './sound';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-_#';

/**
 * Tactile Awwwards micro-interactions:
 * - Fluid dual-layer custom cursor with contextual action pills
 * - Magnetic CTA attraction
 * - 3D perspective card tilt + specular glare
 * - Monospace glyph-scramble decode hover
 */
export function setupAwwwardsInteractions(sound: Soundscape): void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  // 1. Monospace Glyph-Scramble Hover ([data-scramble]) — width-locked to prevent layout shift
  document.addEventListener('pointerover', (e) => {
    if (reducedMotion) return;
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-scramble]');
    if (!el || el.dataset.scrambling === '1') return;

    const original = el.dataset.scrambleText ?? el.textContent ?? '';
    el.dataset.scrambleText = original;
    el.dataset.scrambling = '1';
    el.style.display = 'inline-block';
    el.style.minWidth = `${Math.ceil(el.getBoundingClientRect().width)}px`;
    sound.playHover();

    let frame = 0;
    const total = Math.max(8, Math.min(14, original.length + 2));
    const step = () => {
      frame++;
      const revealed = Math.floor((frame / total) * original.length);
      let out = '';
      for (let i = 0; i < original.length; i++) {
        if (original[i] === ' ') {
          out += ' ';
        } else if (i < revealed) {
          out += original[i];
        } else {
          out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
      }
      el.textContent = out;
      if (frame < total) {
        requestAnimationFrame(step);
      } else {
        el.textContent = original;
        el.style.minWidth = '';
        el.dataset.scrambling = '0';
      }
    };
    requestAnimationFrame(step);
  });

  if (!finePointer || reducedMotion) return;

  // 2. Fluid Dual-Layer Magnetic Custom Cursor
  const dot = document.getElementById('cursor-dot');
  const ring = document.getElementById('cursor-ring');
  const labelEl = document.getElementById('cursor-label');

  if (dot && ring && labelEl) {
    document.body.classList.add('has-custom-cursor');
    let tx = -100;
    let ty = -100;
    let rx = -100;
    let ry = -100;
    let visible = false;

    window.addEventListener(
      'pointermove',
      (e) => {
        tx = e.clientX;
        ty = e.clientY;
        if (!visible) {
          visible = true;
          rx = tx;
          ry = ty;
          dot.classList.add('is-visible');
          ring.classList.add('is-visible');
        }
        const inAudioDock = Boolean((e.target as HTMLElement | null)?.closest('.audio-dock'));
        if (inAudioDock) {
          dot.classList.remove('is-visible');
          ring.classList.remove('is-visible');
          return;
        }
        dot.classList.add('is-visible');
        ring.classList.add('is-visible');
        dot.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;

        const cursorTarget = (e.target as HTMLElement | null)?.closest<HTMLElement>(
          '[data-cursor], a, button'
        );
        const customLabel = cursorTarget?.getAttribute('data-cursor') ?? '';
        if (customLabel) {
          ring.classList.add('is-pill');
          ring.classList.remove('is-hover');
          if (labelEl.textContent !== customLabel) labelEl.textContent = customLabel;
        } else if (cursorTarget) {
          ring.classList.add('is-hover');
          ring.classList.remove('is-pill');
          labelEl.textContent = '';
        } else {
          ring.classList.remove('is-hover', 'is-pill');
          labelEl.textContent = '';
        }
      },
      { passive: true }
    );

    window.addEventListener('pointerdown', () => ring.classList.add('is-down'));
    window.addEventListener('pointerup', () => ring.classList.remove('is-down'));
    window.addEventListener(
      'scroll',
      () => {
        ring.classList.remove('is-hover', 'is-pill');
        if (labelEl.textContent) labelEl.textContent = '';
      },
      { passive: true }
    );
    document.addEventListener('pointerleave', () => {
      dot.classList.remove('is-visible');
      ring.classList.remove('is-visible');
      visible = false;
    });

    const tickCursor = () => {
      rx += (tx - rx) * 0.18;
      ry += (ty - ry) * 0.18;
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      requestAnimationFrame(tickCursor);
    };
    requestAnimationFrame(tickCursor);
  }

  // 3. Magnetic Button Pull ([data-magnetic])
  let activeMag: HTMLElement | null = null;
  document.addEventListener(
    'pointermove',
    (e) => {
      const mag = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-magnetic]');
      if (activeMag && activeMag !== mag) {
        activeMag.style.transform = '';
        activeMag = null;
      }
      if (!mag) return;
      activeMag = mag;
      const r = mag.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.22;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.26;
      mag.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    },
    { passive: true }
  );

  // 4. 3D Perspective Card Tilt + Specular Glare ([data-tilt])
  let activeTilt: HTMLElement | null = null;
  document.addEventListener(
    'pointermove',
    (e) => {
      const card = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tilt]');
      if (activeTilt && activeTilt !== card) {
        activeTilt.style.setProperty('--tilt-x', '0deg');
        activeTilt.style.setProperty('--tilt-y', '0deg');
        activeTilt = null;
      }
      if (!card) return;
      activeTilt = card;
      const r = card.getBoundingClientRect();
      const nx = (e.clientX - r.left) / Math.max(r.width, 1) - 0.5;
      const ny = (e.clientY - r.top) / Math.max(r.height, 1) - 0.5;
      card.style.setProperty('--tilt-x', `${(-ny * 7.5).toFixed(2)}deg`);
      card.style.setProperty('--tilt-y', `${(nx * 8.5).toFixed(2)}deg`);
    },
    { passive: true }
  );

  // 5. Subtle audio hover feedback on major interactive cards & buttons
  document.addEventListener('pointerenter', (e) => {
    const target = (e.target as HTMLElement | null)?.closest?.('.btn, .h-project-card, .icon-pill');
    if (target) sound.playHover();
  }, true);
}
