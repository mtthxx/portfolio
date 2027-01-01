/**
 * Cinematic ~850ms Obsidian Calibration Boot Curtain
 * Skips automatically on repeat visits in the same session or prefers-reduced-motion.
 */

export function runBootSequence(wasmReadyPromise: Promise<void>): void {
  const curtain = document.getElementById('boot-curtain');
  const counterEl = document.getElementById('boot-counter');
  const fillEl = document.getElementById('boot-bar-fill');
  const statusEl = document.getElementById('boot-status');
  const skipBtn = document.getElementById('boot-skip');

  const finishImmediate = () => {
    document.documentElement.classList.add('boot-done');
    document.body.classList.add('hero-entered');
    if (curtain) curtain.remove();
    try {
      sessionStorage.setItem('latent-booted', '1');
    } catch {}
  };

  if (
    !curtain ||
    document.documentElement.classList.contains('skip-boot') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    finishImmediate();
    return;
  }

  let finished = false;
  let wasmDone = false;
  wasmReadyPromise.then(() => {
    wasmDone = true;
  });

  const openCurtain = () => {
    if (finished) return;
    finished = true;
    try {
      sessionStorage.setItem('latent-booted', '1');
    } catch {}
    if (counterEl) counterEl.textContent = '100';
    if (fillEl) fillEl.style.transform = 'scaleX(1)';
    if (statusEl) statusEl.textContent = 'MANIFOLD ONLINE · 60 FPS';
    curtain.classList.add('is-splitting');
    document.body.classList.add('hero-entered');
    window.setTimeout(() => {
      document.documentElement.classList.add('boot-done');
      curtain.remove();
    }, 760);
  };

  skipBtn?.addEventListener('click', openCurtain);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
      openCurtain();
      window.removeEventListener('keydown', onKey);
    }
  };
  window.addEventListener('keydown', onKey);

  const start = performance.now();
  const minDuration = 720;

  const tick = (now: number) => {
    if (finished) return;
    const elapsed = now - start;
    const raw = Math.min(1, elapsed / minDuration);
    const eased = 1 - Math.pow(1 - raw, 3);
    // Hold briefly at 94% until WASM reports ready (max 450ms grace)
    const cap = wasmDone || elapsed > 1150 ? 1 : 0.94;
    const pct = Math.round(eased * cap * 100);

    if (counterEl) counterEl.textContent = String(pct).padStart(3, '0');
    if (fillEl) fillEl.style.transform = `scaleX(${(pct / 100).toFixed(3)})`;
    if (statusEl && pct > 52) {
      statusEl.textContent = 'COMPILING WGSL RAYMARCHED SDF CORE';
    }

    if (pct >= 100) {
      window.removeEventListener('keydown', onKey);
      openCurtain();
      return;
    }
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
}
