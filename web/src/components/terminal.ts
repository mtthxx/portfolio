import type { CvData, ProjectItem } from '../generated/cv-data';

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

interface TerminalCallbacks {
  openProject: (project: ProjectItem) => void;
  setTheme: (mode: 'dark' | 'light') => void;
  toggleSound: () => boolean;
  downloadPdf: () => void;
  copyEmail: () => void;
}

const QUICK_CHIPS = [
  { label: 'whoami', cmd: 'whoami' },
  { label: 'rupeesleuth', cmd: 'tell me about rupeesleuth' },
  { label: 'ls projects', cmd: 'ls projects' },
  { label: 'stack', cmd: 'stack' },
  { label: 'education', cmd: 'education' },
  { label: 'pdf', cmd: 'pdf' },
];

export function setupAskCvTerminal(cv: CvData, callbacks: TerminalCallbacks) {
  const backdrop = document.getElementById('terminal-backdrop') as HTMLElement | null;
  const output = document.getElementById('terminal-output') as HTMLElement | null;
  const chipsEl = document.getElementById('terminal-chips') as HTMLElement | null;
  const form = document.getElementById('terminal-form') as HTMLFormElement | null;
  const input = document.getElementById('terminal-input') as HTMLInputElement | null;
  const titleEl = document.getElementById('terminal-title');

  const handle = cv.profile.name.toLowerCase().split(/\s+/)[0] || 'cv';
  if (titleEl) titleEl.textContent = `${handle}@latent — zsh — local cv-query`;

  const appendBlock = (html: string, cls = 'term-line') => {
    if (!output) return;
    const div = document.createElement('div');
    div.className = cls;
    div.innerHTML = html;
    output.appendChild(div);
    output.scrollTop = output.scrollHeight;
  };

  const greet = () => {
    if (!output) return;
    output.innerHTML = '';
    appendBlock(
      `<span class="term-accent">LATENT-CV SHELL v2.0</span> · zero-latency local query engine backed by <code>cv.toml</code>`,
      'term-banner'
    );
    appendBlock(
      `Ask natural questions (e.g. <code>"tell me about rupeesleuth"</code>, <code>"ai &amp; ml skills?"</code>) or run <code>help</code>, <code>whoami</code>, <code>ls projects</code>, <code>open rupeesleuth</code>, <code>theme light</code>, <code>pdf</code>.`
    );
  };

  const respond = (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;

    appendBlock(`<span class="term-cmd-prefix">❯</span> <span class="term-cmd-text">${esc(q)}</span>`, 'term-cmd-echo');
    const low = q.toLowerCase();

    if (low === 'clear' || low === 'cls') {
      greet();
      return;
    }

    if (low === 'help' || low === '?') {
      appendBlock(
        `Available commands:<br/>
        <code>whoami</code> — role, summary &amp; availability<br/>
        <code>experience</code> — career timeline highlights<br/>
        <code>ls projects</code> — list flagship ML/Rust systems<br/>
        <code>open &lt;name&gt;</code> — open deep-dive drawer (e.g. <code>open latentspec</code>)<br/>
        <code>stack</code> — core languages, kernels &amp; infra<br/>
        <code>education</code> — degrees &amp; honors<br/>
        <code>contact</code> / <code>pdf</code> — copy email or download 1-page Typst PDF<br/>
        <code>theme dark|light</code> / <code>sound</code> — control site environment`
      );
      return;
    }

    if (low === 'pdf' || low.includes('resume') || low.includes('download')) {
      callbacks.downloadPdf();
      appendBlock(`<span class="term-ok">✓</span> Triggered download of auto-synced Typst <code>resume.pdf</code>.`);
      return;
    }

    if (low.startsWith('theme')) {
      const next = low.includes('light') ? 'light' : 'dark';
      callbacks.setTheme(next);
      appendBlock(`<span class="term-ok">✓</span> Switched shader &amp; UI to <code>${next}</code> theme.`);
      return;
    }

    if (low.startsWith('sound') || low.startsWith('audio')) {
      const on = callbacks.toggleSound();
      appendBlock(`<span class="term-ok">✓</span> Procedural Web Audio soundscape: <code>${on ? 'ON' : 'OFF'}</code>.`);
      return;
    }

    if (low.startsWith('open ')) {
      const needle = low.slice(5).trim();
      const match = cv.projects.find(
        (p) => p.id.toLowerCase().includes(needle) || p.title.toLowerCase().includes(needle)
      );
      if (match) {
        close();
        callbacks.openProject(match);
        return;
      }
      appendBlock(`<span class="term-warn">!</span> Project "${esc(needle)}" not found. Try <code>ls projects</code>.`);
      return;
    }

    if (
      low === 'whoami' ||
      low === 'about' ||
      low === 'summary' ||
      low.startsWith('who is') ||
      low.startsWith('who are')
    ) {
      appendBlock(
        `<strong>${esc(cv.profile.name)}</strong> — ${esc(cv.profile.role)} (${esc(cv.profile.location)})<br/>
        ${esc(cv.profile.summary)}<br/>
        <span class="term-accent">Status:</span> ${esc(cv.profile.availability)}`
      );
      return;
    }

    if (low === 'contact' || low.includes('email') || low.includes('phone') || low.includes('hire') || low.includes('call')) {
      callbacks.copyEmail();
      const contactStr = cv.profile.email || cv.profile.phone || cv.profile.linkedin_url;
      appendBlock(
        `<span class="term-ok">✓</span> Copied <code>${esc(contactStr)}</code> to clipboard.<br/>
        LinkedIn: <a class="term-link" href="${esc(cv.profile.linkedin_url)}" target="_blank" rel="noopener noreferrer">${esc(cv.profile.linkedin_url)}</a>`
      );
      return;
    }

    if (low === 'ls projects' || low === 'projects' || low.includes('best project') || low.includes('built')) {
      const rows = cv.projects
        .map(
          (p, i) =>
            `<code>0${i + 1}</code> <strong>${esc(p.title)}</strong> <span class="term-accent">[${esc(p.metric)}]</span> — ${esc(p.subtitle)}`
        )
        .join('<br/>');
      appendBlock(`${rows}<br/><span class="term-muted">Tip: run <code>open latentspec</code> to inspect full architecture.</span>`);
      return;
    }

    if (low === 'experience' || low === 'work' || low.includes('career') || low.includes('worked')) {
      const rows = cv.experience
        .map(
          (e) =>
            `<strong>${esc(e.role)}</strong> @ ${esc(e.org)} <span class="term-muted">(${esc(e.period)})</span><br/>• ${esc(e.highlights[0])}`
        )
        .join('<br/><br/>');
      appendBlock(rows);
      return;
    }

    if (low === 'stack' || low === 'skills' || low.includes('tech') || low.includes('language')) {
      const rows = cv.skills
        .map(
          (g) =>
            `<span class="term-accent">${esc(g.group)}:</span> ${esc(g.items.map((x) => x.name).join(' · '))}`
        )
        .join('<br/>');
      appendBlock(rows);
      return;
    }

    if (low.includes('education') || low.includes('school') || low.includes('degree') || low.includes('award')) {
      const ed = cv.education
        .map((e) => `<strong>${esc(e.institution)}</strong> — ${esc(e.degree)} (${esc(e.period)})`)
        .join('<br/>');
      const aw = cv.awards
        .map((a) => `★ ${esc(a.title)} (${esc(a.year)})`)
        .join('<br/>');
      appendBlock(`${ed}<br/><br/>${aw}`);
      return;
    }

    // Smart keyword search across projects, experience, and skills
    const tokens = low.split(/\W+/).filter((t) => t.length > 2);
    const matchingProjects = cv.projects.filter((p) =>
      tokens.some((tok) =>
        `${p.title} ${p.subtitle} ${p.summary} ${p.tags.join(' ')}`.toLowerCase().includes(tok)
      )
    );
    const matchingExp = cv.experience.filter((e) =>
      tokens.some((tok) =>
        `${e.org} ${e.role} ${e.summary} ${e.highlights.join(' ')} ${e.stack.join(' ')}`
          .toLowerCase()
          .includes(tok)
      )
    );

    if (matchingProjects.length > 0 || matchingExp.length > 0) {
      const parts: string[] = [];
      if (matchingExp.length > 0) {
        parts.push(
          `<span class="term-accent">Relevant Experience:</span><br/>` +
            matchingExp
              .map((e) => `• <strong>${esc(e.org)}</strong> (${esc(e.period)}): ${esc(e.highlights[0])}`)
              .join('<br/>')
        );
      }
      if (matchingProjects.length > 0) {
        parts.push(
          `<span class="term-accent">Matching Systems:</span><br/>` +
            matchingProjects
              .map((p) => `• <strong>${esc(p.title)}</strong> [${esc(p.metric)}]: ${esc(p.summary)}`)
              .join('<br/>')
        );
      }
      appendBlock(parts.join('<br/><br/>'));
      return;
    }

    appendBlock(
      `No exact match for "${esc(q)}". Try <code>whoami</code>, <code>experience</code>, <code>ls projects</code>, <code>stack</code>, or <code>help</code>.`
    );
  };

  if (chipsEl) {
    chipsEl.innerHTML = QUICK_CHIPS.map(
      (c) => `<button type="button" class="term-chip" data-term-cmd="${esc(c.cmd)}">${esc(c.label)}</button>`
    ).join('');
    chipsEl.querySelectorAll<HTMLButtonElement>('.term-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cmd = btn.dataset.termCmd ?? '';
        respond(cmd);
        input?.focus();
      });
    });
  }

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input) return;
    const val = input.value;
    input.value = '';
    respond(val);
  });

  const open = () => {
    if (!backdrop) return;
    if (output && output.childElementCount === 0) greet();
    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => input?.focus());
  };

  const close = () => {
    if (!backdrop) return;
    backdrop.hidden = true;
    document.body.style.overflow = '';
  };

  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  document.getElementById('terminal-close')?.addEventListener('click', close);
  document.getElementById('terminal-open')?.addEventListener('click', open);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop && !backdrop.hidden) close();
  });

  return { open, close, isOpen: () => Boolean(backdrop && !backdrop.hidden) };
}
