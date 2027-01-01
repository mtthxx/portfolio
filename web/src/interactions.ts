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
    let cursorRaf = 0;

    const tickCursor = () => {
      const dx = tx - rx;
      const dy = ty - ry;
      rx += dx * 0.22;
      ry += dy * 0.22;
      ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
      if (Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35) {
        cursorRaf = requestAnimationFrame(tickCursor);
      } else {
        rx = tx;
        ry = ty;
        ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
        cursorRaf = 0;
      }
    };

    const wakeCursor = () => {
      if (!cursorRaf) cursorRaf = requestAnimationFrame(tickCursor);
    };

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
        dot.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
        wakeCursor();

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
      if (cursorRaf) {
        cancelAnimationFrame(cursorRaf);
        cursorRaf = 0;
      }
    });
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

  // 4. Subtle audio hover feedback on major interactive cards & buttons
  document.addEventListener('pointerenter', (e) => {
    const target = (e.target as HTMLElement | null)?.closest?.('.btn, .h-project-card, .icon-pill');
    if (target) sound.playHover();
  }, true);
}
