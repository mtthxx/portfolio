import type { CvData, ProjectItem } from '../generated/cv-data';

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

let toastTimer: number | undefined;

export function showToast(message: string): void {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-shown');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.remove('is-shown');
  }, 2400);
}

export async function copyText(text: string, label: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} copied to clipboard`);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    showToast(`${label} copied`);
  }
}

export function createProjectDrawer() {
  const backdrop = document.getElementById('project-drawer-backdrop') as HTMLElement | null;
  const drawer = document.getElementById('project-drawer') as HTMLElement | null;
  let lastFocused: HTMLElement | null = null;

  const close = () => {
    if (!backdrop) return;
    backdrop.classList.remove('is-open');
    window.setTimeout(() => {
      backdrop.hidden = true;
      document.body.style.overflow = '';
      lastFocused?.focus();
    }, 240);
  };

  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop && !backdrop.hidden) {
      close();
    }
  });

  const open = (project: ProjectItem) => {
    if (!backdrop || !drawer) return;
    lastFocused = document.activeElement as HTMLElement | null;

    drawer.innerHTML = `
      <div class="drawer-head">
        <div>
          <div class="project-cat-row" style="margin-bottom:8px;">
            <span class="cluster-swatch" style="color:hsl(${project.cluster_hue},86%,64%); background:hsl(${project.cluster_hue},86%,64%);"></span>
            <span>${esc(project.category)} · ${esc(project.year)}</span>
          </div>
          <h2 id="drawer-title" class="project-title" style="font-size:1.75rem;">${esc(project.title)}</h2>
          <p class="project-subtitle">${esc(project.subtitle)}</p>
          <div style="margin-top:10px; display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
            <span class="project-metric">${esc(project.metric)}</span>
            <span class="tag-chip">${esc(project.venue)}</span>
          </div>
        </div>
        <button type="button" class="drawer-close" id="drawer-close-btn" aria-label="Close deep-dive panel">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div class="hero-cta-row" style="margin-bottom: 18px;">
        ${project.code_url ? `<a href="${esc(project.code_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="height:38px; padding:0 16px; font-size:0.82rem;">Source Code ↗</a>` : ''}
        ${project.demo_url ? `<a href="${esc(project.demo_url)}" class="btn btn-secondary" style="height:38px; padding:0 16px; font-size:0.82rem;">Explore Live ↗</a>` : ''}
      </div>

      <div class="drawer-section-label">Overview &amp; Problem</div>
      <p style="margin:0; color:var(--text-secondary); font-size:0.95rem; line-height:1.68;">
        ${esc(project.overview)}
      </p>

      <div class="drawer-section-label">Systems &amp; Architecture</div>
      <ul class="drawer-list">
        ${project.architecture.map((line) => `<li>${esc(line)}</li>`).join('')}
      </ul>

      <div class="drawer-section-label">Measured Impact</div>
      <ul class="drawer-list">
        ${project.results.map((line) => `<li>${esc(line)}</li>`).join('')}
      </ul>

      <div class="drawer-section-label">Stack &amp; Keywords</div>
      <div class="stack-row">
        ${project.tags.map((t) => `<span class="tag-chip is-accent">${esc(t)}</span>`).join('')}
      </div>
    `;

    drawer.querySelector('#drawer-close-btn')?.addEventListener('click', close);

    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      (drawer.querySelector('#drawer-close-btn') as HTMLElement | null)?.focus();
    });
  };

  return { open, close };
}

export interface CommandAction {
  id: string;
  label: string;
  group: string;
  keywords: string;
  run: () => void;
}

export function setupCommandPalette(
  cv: CvData,
  callbacks: {
    toggleTheme: () => void;
    toggleQuickScan: () => void;
    copyEmail: () => void;
    downloadPdf: () => void;
    openProject: (project: ProjectItem) => void;
  }
) {
  const backdrop = document.getElementById('cmd-backdrop') as HTMLElement | null;
  const input = document.getElementById('cmd-input') as HTMLInputElement | null;
  const list = document.getElementById('cmd-list') as HTMLElement | null;

  const actions: CommandAction[] = [
    {
      id: 'pdf',
      label: 'Download Auto-Synced PDF Resume',
      group: 'Action',
      keywords: 'pdf resume cv download export',
      run: callbacks.downloadPdf,
    },
    {
      id: 'email',
      label: cv.profile.email
        ? `Copy Email (${cv.profile.email})`
        : `Copy Contact (${cv.profile.phone || 'LinkedIn'})`,
      group: 'Action',
      keywords: 'email phone contact mail copy',
      run: callbacks.copyEmail,
    },
    {
      id: 'theme',
      label: 'Switch Dark Obsidian / Archival Light Theme',
      group: 'View',
      keywords: 'theme dark light mode color',
      run: callbacks.toggleTheme,
    },
    {
      id: 'quickscan',
      label: 'Toggle Quick-Scan Recruiter Mode',
      group: 'View',
      keywords: 'quick scan compact recruiter mode',
      run: callbacks.toggleQuickScan,
    },
    ...[
      ['hero', '00 // Hero & Overview'],
      ['experience', '01 // Experience'],
      ['projects', '02 // Selected Systems & Projects'],
      ['skills', '03 // Skills & Tech Stack'],
      ['education', '04 // Education & Honors'],
      ['feeds', '05 // Open-Source Activity'],
      ['contact', '06 // Contact & Links'],
    ].map(([id, label]) => ({
      id: `jump-${id}`,
      label: `Jump to ${label}`,
      group: 'Section',
      keywords: `${id} ${label.toLowerCase()}`,
      run: () => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      },
    })),
    ...cv.projects.map((p) => ({
      id: `proj-${p.id}`,
      label: `Inspect ${p.title} — ${p.subtitle}`,
      group: 'Project',
      keywords: `${p.title} ${p.subtitle} ${p.tags.join(' ')}`.toLowerCase(),
      run: () => callbacks.openProject(p),
    })),
  ];

  let selectedIndex = 0;
  let filtered = actions;

  const renderList = () => {
    if (!list) return;
    list.innerHTML = filtered
      .map(
        (act, idx) => `
      <li>
        <button type="button" class="cmd-item ${idx === selectedIndex ? 'is-selected' : ''}" data-cmd-idx="${idx}">
          <span>${esc(act.label)}</span>
          <span class="cmd-item-group">${esc(act.group)}</span>
        </button>
      </li>
    `
      )
      .join('');

    list.querySelectorAll<HTMLButtonElement>('.cmd-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.cmdIdx ?? '0');
        close();
        filtered[idx]?.run();
      });
    });
  };

  const open = () => {
    if (!backdrop || !input) return;
    backdrop.hidden = false;
    input.value = '';
    filtered = actions;
    selectedIndex = 0;
    renderList();
    requestAnimationFrame(() => input.focus());
  };

  const close = () => {
    if (!backdrop) return;
    backdrop.hidden = true;
  };

  input?.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    filtered = q
      ? actions.filter(
          (a) => a.label.toLowerCase().includes(q) || a.keywords.toLowerCase().includes(q)
        )
      : actions;
    selectedIndex = 0;
    renderList();
  });

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = (selectedIndex + 1) % Math.max(filtered.length, 1);
      renderList();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = (selectedIndex - 1 + Math.max(filtered.length, 1)) % Math.max(filtered.length, 1);
      renderList();
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      const target = filtered[selectedIndex];
      close();
      target.run();
    } else if (e.key === 'Escape') {
      close();
    }
  });

  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  document.getElementById('cmd-open')?.addEventListener('click', open);

  return { open, close, isOpen: () => Boolean(backdrop && !backdrop.hidden) };
}
