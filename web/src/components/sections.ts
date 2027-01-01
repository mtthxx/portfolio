import type {
  CvData,
  ProjectItem,
  GithubRepoSnapshot,
  ReleaseItemSnapshot,
} from '../generated/cv-data';

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function splitHeroLines(headline: string): { line1: string; line2: string; accent: string } {
  const words = headline.trim().split(/\s+/);
  if (words.length <= 4) {
    return { line1: words.slice(0, 2).join(' '), line2: '', accent: words.slice(2).join(' ') };
  }
  const line1 = words.slice(0, 3).join(' ');
  const rest = words.slice(3);
  const split = Math.max(1, rest.length - 3);
  return {
    line1,
    line2: rest.slice(0, split).join(' '),
    accent: rest.slice(split).join(' '),
  };
}

export function renderHero(container: HTMLElement, cv: CvData): void {
  const { profile, metrics } = cv;
  const pdfFilename = `${profile.name.replace(/\s+/g, '-')}-CV.pdf`;
  const parts = splitHeroLines(profile.headline);

  container.innerHTML = `
    <div class="swiss-meta-strip">
      <div class="availability-pill">
        <span class="availability-dot" aria-hidden="true"></span>
        <span>${esc(profile.availability)}</span>
      </div>
      <div class="swiss-coords">
        <span>${esc(profile.name.toUpperCase())}</span>
        <span class="meta-sep">//</span>
        <span>${esc(profile.role.toUpperCase())}</span>
        <span class="meta-sep meta-hide-sm">//</span>
        <span class="meta-hide-sm">${esc(profile.location.toUpperCase())}</span>
      </div>
    </div>

    <div class="hero-stage">
      <h1 class="hero-monumental">
        <span class="split-line hero-drift-left">
          <span class="split-inner" style="--stagger:0">${esc(parts.line1)}</span>
        </span>
        ${
          parts.line2
            ? `<span class="split-line hero-drift-mid">
                <span class="split-inner" style="--stagger:1">${esc(parts.line2)}</span>
              </span>`
            : ''
        }
        <span class="split-line hero-drift-right">
          <span class="split-inner hero-serif" style="--stagger:2">${esc(parts.accent)}</span>
        </span>
      </h1>
    </div>

    <div class="hero-bottom-grid">
      <div class="hero-bottom-left">
        <p class="hero-subtitle">${esc(profile.subheadline)}</p>

        <div class="hero-cta-row">
          <a
            href="./resume.pdf"
            download="${esc(pdfFilename)}"
            class="btn btn-primary"
            id="hero-pdf-btn"
            data-magnetic
            data-cursor="PDF"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Download PDF Resume</span>
          </a>

          <button
            type="button"
            class="btn btn-secondary"
            data-action="open-terminal"
            data-magnetic
            data-cursor="ASK"
          >
            <span class="term-prompt-icon">&gt;_</span>
            <span>Ask My CV</span>
          </button>

          ${
            profile.email
              ? `<button
                  type="button"
                  class="btn btn-ghost"
                  data-action="copy-email"
                  data-magnetic
                  data-cursor="COPY"
                >
                  <span>Copy Email</span>
                </button>`
              : `<button
                  type="button"
                  class="btn btn-ghost"
                  data-action="copy-phone"
                  data-magnetic
                  data-cursor="COPY"
                >
                  <span>Copy Phone</span>
                </button>`
          }
        </div>
      </div>

      <div class="swiss-metrics-ribbon">
        ${metrics
          .map(
            (m, i) => `
          <div class="swiss-metric-cell">
            <span class="swiss-metric-idx">0${i + 1}</span>
            <div class="metric-value">${esc(m.value)}</div>
            <div class="metric-label">${esc(m.label)}</div>
            <div class="metric-detail">${esc(m.detail)}</div>
          </div>
        `
          )
          .join('')}
      </div>
    </div>

    <a href="#manifesto" class="scroll-cue" data-cursor="SCROLL">
      <span class="scroll-cue-line" aria-hidden="true"></span>
      <span>Scroll to warp manifold</span>
    </a>
  `;
}

export function renderManifesto(container: HTMLElement): void {
  const statement = [
    { text: 'I', accent: false },
    { text: 'build', accent: false },
    { text: 'practical', accent: false },
    { text: 'AI', accent: true },
    { text: 'systems', accent: true },
    { text: 'and', accent: false },
    { text: 'data-driven', accent: false },
    { text: 'software', accent: false },
    { text: 'combining', accent: false },
    { text: 'neural', accent: true },
    { text: 'networks,', accent: true },
    { text: 'clean', accent: false },
    { text: 'full-stack', accent: true },
    { text: 'engineering,', accent: false },
    { text: 'and', accent: false },
    { text: 'measurable', accent: true },
    { text: 'reliability.', accent: false },
  ];

  container.innerHTML = `
    <div class="manifesto-sticky">
      <div class="manifesto-frame">
        <div class="swiss-rule-head">
          <span class="section-eyebrow">00.5 // Engineering Philosophy</span>
          <span class="manifesto-counter" id="manifesto-pct">00%</span>
        </div>

        <p class="manifesto-text">
          ${statement
            .map(
              (w) =>
                `<span class="manifesto-word ${w.accent ? 'is-serif-word' : ''}">${esc(w.text)}</span>`
            )
            .join(' ')}
        </p>

        <div class="manifesto-foot">
          <span>SCROLL-SCRUBBED · REAL-TIME RUST + WGSL</span>
          <span>ZERO RUNTIME BLOAT</span>
        </div>
      </div>
    </div>
  `;
}

export function renderExperience(container: HTMLElement, cv: CvData): void {
  container.innerHTML = `
    <div class="swiss-section-head" data-reveal>
      <div>
        <div class="section-eyebrow">01 // Experience</div>
        <h2 class="section-title">Internships &amp; <span class="serif-accent">leadership</span> in depth.</h2>
      </div>
      <p class="section-lead">${esc(cv.profile.summary)}</p>
    </div>

    <div class="stack-cards-wrap">
      ${cv.experience
        .map(
          (exp, idx) => `
        <article
          class="glass-card stack-card"
          style="--card-idx: ${idx};"
        >
          <div class="stack-card-index-row">
            <span class="stack-card-num">0${idx + 1} / 0${cv.experience.length}</span>
            <span class="tag-chip is-accent">${esc(exp.tag)}</span>
            <span class="stack-card-period">${esc(exp.period)} · ${esc(exp.location)}</span>
          </div>

          <div class="stack-card-grid">
            <div class="stack-card-left">
              <div class="timeline-org">${esc(exp.org)}</div>
              <h3 class="timeline-role">${esc(exp.role)}</h3>
              <p class="timeline-summary">${esc(exp.summary)}</p>
              <div class="stack-row">
                ${exp.stack.map((tech) => `<span class="tag-chip">${esc(tech)}</span>`).join('')}
              </div>
            </div>

            <div class="stack-card-right">
              <ul class="timeline-highlights">
                ${exp.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}
              </ul>
            </div>
          </div>
        </article>
      `
        )
        .join('')}
    </div>
  `;
}

export function renderProjects(
  container: HTMLElement,
  cv: CvData,
  onSelectProject: (project: ProjectItem) => void,
  onHoverCluster: (clusterIdx: number, hovering: boolean) => void
): void {
  const categories = ['All', ...Array.from(new Set(cv.projects.map((p) => p.category)))];
  let activeCategory = 'All';

  const draw = () => {
    const filtered =
      activeCategory === 'All'
        ? cv.projects
        : cv.projects.filter((p) => p.category === activeCategory);

    container.innerHTML = `
      <div class="projects-sticky-stage">
        <div class="projects-stage-head">
          <div>
            <div class="section-eyebrow">02 // Selected Systems &amp; Builds</div>
            <h2 class="section-title">Flagship <span class="serif-accent">architecture</span> filmstrip.</h2>
          </div>

          <div class="projects-stage-meta">
            <div class="projects-counter" id="projects-counter">01 / 0${filtered.length}</div>
            <div class="filter-bar" role="tablist" aria-label="Filter projects by domain">
              ${categories
                .map(
                  (cat) => `
                <button
                  type="button"
                  role="tab"
                  aria-selected="${cat === activeCategory}"
                  class="filter-pill ${cat === activeCategory ? 'is-active' : ''}"
                  data-cat="${esc(cat)}"
                >${esc(cat)}</button>
              `
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="h-track-viewport">
          <div class="h-track" id="projects-h-track">
            ${filtered
              .map((proj, idx) => {
                const globalIdx = cv.projects.findIndex((p) => p.id === proj.id);
                const swatchColor = `hsl(${proj.cluster_hue}, 86%, 64%)`;
                return `
                <button
                  type="button"
                  class="glass-card h-project-card"
                  data-project-id="${esc(proj.id)}"
                  data-cluster-idx="${globalIdx % 5}"
                  data-tilt
                  data-cursor="INSPECT"
                  style="--proj-accent: ${swatchColor};"
                >
                  <span class="h-card-bg-num" aria-hidden="true">0${idx + 1}</span>

                  <div class="h-card-body">
                    <div class="project-top">
                      <span class="project-cat-row">
                        <span class="cluster-swatch" style="color:${swatchColor}; background:${swatchColor};"></span>
                        <span>${esc(proj.category)} · ${esc(proj.year)}</span>
                      </span>
                      <span class="project-metric">${esc(proj.metric)}</span>
                    </div>

                    <div class="h-card-titles">
                      <h3 class="project-title">${esc(proj.title)}</h3>
                      <p class="project-subtitle">${esc(proj.subtitle)}</p>
                    </div>

                    <p class="project-summary">${esc(proj.summary)}</p>

                    <ul class="h-card-bullets">
                      ${proj.results
                        .slice(0, 2)
                        .map((r) => `<li>${esc(r)}</li>`)
                        .join('')}
                    </ul>
                  </div>

                  <div class="project-footer">
                    <div class="stack-row">
                      ${proj.tags.slice(0, 4).map((t) => `<span class="tag-chip">${esc(t)}</span>`).join('')}
                    </div>
                    <span class="project-inspect-cta">
                      <span>Deep Dive</span>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
                      </svg>
                    </span>
                  </div>
                </button>
              `;
              })
              .join('')}
          </div>
        </div>

        <div class="projects-progress-bar">
          <div class="projects-progress-fill" id="projects-progress-fill"></div>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.cat ?? 'All';
        draw();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('.h-project-card').forEach((card) => {
      const clusterIdx = Number(card.dataset.clusterIdx ?? '-1');
      const projectId = card.dataset.projectId;
      const proj = cv.projects.find((p) => p.id === projectId);

      card.addEventListener('mouseenter', () => onHoverCluster(clusterIdx, true));
      card.addEventListener('focus', () => onHoverCluster(clusterIdx, true));
      card.addEventListener('mouseleave', () => onHoverCluster(-1, false));
      card.addEventListener('blur', () => onHoverCluster(-1, false));
      card.addEventListener('click', () => {
        if (proj) onSelectProject(proj);
      });
    });
  };

  draw();
}

export function renderSkills(container: HTMLElement, cv: CvData): void {
  container.innerHTML = `
    <div class="swiss-section-head" data-reveal>
      <div>
        <div class="section-eyebrow">03 // Skills, Kernels &amp; Infra</div>
        <h2 class="section-title">Full-stack <span class="serif-accent">ML systems</span> precision.</h2>
      </div>
      <p class="section-lead">From mathematical foundations and custom Triton/CUDA kernels down to zero-overhead Rust/WebGPU runtimes. Glowing nodes mark daily core fluency.</p>
    </div>

    <div class="swiss-matrix-grid">
      ${cv.skills
        .map(
          (grp, idx) => `
        <div class="glass-card swiss-matrix-cell" data-reveal>
          <div class="swiss-cell-top">
            <span class="swiss-metric-idx">0${idx + 1}</span>
            <h3 class="skill-group-title">${esc(grp.group)}</h3>
          </div>
          <p class="skill-group-desc">${esc(grp.description)}</p>
          <div class="skill-pills">
            ${grp.items
              .map(
                (item) => `
              <span class="skill-pill ${item.tier === 'core' ? 'is-core' : ''}">
                <span class="skill-tier-dot" aria-hidden="true"></span>
                <span>${esc(item.name)}</span>
              </span>
            `
              )
              .join('')}
          </div>
        </div>
      `
        )
        .join('')}
    </div>
  `;
}

export function renderEducationAndAwards(container: HTMLElement, cv: CvData): void {
  container.innerHTML = `
    <div class="swiss-section-head" data-reveal>
      <div>
        <div class="section-eyebrow">04 // Education &amp; Certifications</div>
        <h2 class="section-title">Academic <span class="serif-accent">foundations</span> &amp; credentials.</h2>
      </div>
      <p class="section-lead">B.Tech in Artificial Intelligence &amp; Data Science at IIIT Sri City, reinforced by Stanford/DeepLearning.AI and Google certifications.</p>
    </div>

    <div class="edu-awards-split">
      <div class="glass-card sub-panel" data-reveal>
        <h3 class="sub-panel-title">Education</h3>
        ${cv.education
          .map(
            (edu) => `
          <div class="edu-item">
            <div class="edu-top">
              <span class="edu-school">${esc(edu.institution)}</span>
              <span class="edu-period">${esc(edu.period)}</span>
            </div>
            <div class="edu-degree">${esc(edu.degree)}</div>
            <div class="edu-focus">${esc(edu.focus)}</div>
            ${edu.honors ? `<div class="edu-focus" style="color: var(--accent-primary);">${esc(edu.honors)}</div>` : ''}
          </div>
        `
          )
          .join('')}
        ${
          cv.profile.interests && cv.profile.interests.length > 0
            ? `
          <div style="margin-top:20px; padding-top:16px; border-top:1px solid var(--border-subtle);">
            <h4 class="sub-panel-title" style="margin-bottom:10px;">Areas of Interest</h4>
            <div class="stack-row">
              ${cv.profile.interests.map((item) => `<span class="tag-chip is-accent">${esc(item)}</span>`).join('')}
            </div>
          </div>
        `
            : ''
        }
      </div>

      <div class="glass-card sub-panel" data-reveal>
        <h3 class="sub-panel-title">Certifications &amp; Merit</h3>
        ${cv.awards
          .map(
            (aw) => `
          <div class="award-item">
            <div class="edu-top">
              <span class="edu-school">${esc(aw.title)}</span>
              <span class="edu-period">${esc(aw.year)}</span>
            </div>
            <div class="edu-focus">${esc(aw.issuer)} — ${esc(aw.detail)}</div>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;
}

function profileHandleLabel(cv: CvData): string {
  return cv.profile.github_username ? `@${esc(cv.profile.github_username)}` : 'GitHub';
}

export function renderFeeds(
  container: HTMLElement,
  cv: CvData,
  githubRepos: GithubRepoSnapshot[],
  releases: ReleaseItemSnapshot[],
  statusText: string,
  onRefresh: () => void
): void {
  container.innerHTML = `
    <div class="swiss-section-head" data-reveal>
      <div>
        <div class="section-eyebrow">05 // Open-Source Velocity</div>
        <h2 class="section-title">Live <span class="serif-accent">telemetry</span> &amp; releases.</h2>
      </div>
      <div class="feeds-toolbar" style="margin:0;">
        <span class="feed-status-note" id="feed-status-text">${esc(statusText)}</span>
        <button type="button" class="icon-pill" id="refresh-feeds-btn" data-cursor="SYNC">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
            <path d="M16 16h5v5" />
          </svg>
          <span>Sync GitHub</span>
        </button>
      </div>
    </div>

    <div class="feeds-grid">
      <div class="glass-card feed-panel" data-reveal>
        <div class="feed-panel-head">
          <h3 class="sub-panel-title" style="margin:0;">Featured Repositories</h3>
          <a href="${esc(cv.profile.github_url)}" target="_blank" rel="noopener noreferrer" class="mini-link" data-cursor="OPEN ↗">${profileHandleLabel(cv)} ↗</a>
        </div>
        <div class="feed-list">
          ${githubRepos
            .map(
              (repo) => `
            <a href="${esc(repo.url)}" target="_blank" rel="noopener noreferrer" class="feed-item" data-cursor="OPEN ↗">
              <div class="feed-item-top">
                <span class="feed-item-title">${esc(repo.name)}</span>
                <span class="feed-item-meta">${repo.stars > 0 ? `★ ${repo.stars.toLocaleString()} · ` : ''}${esc(repo.language)}</span>
              </div>
              <p class="feed-item-desc">${esc(repo.description)}</p>
            </a>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="glass-card feed-panel" data-reveal>
        <div class="feed-panel-head">
          <h3 class="sub-panel-title" style="margin:0;">Focus &amp; Milestones</h3>
          <a href="${esc(cv.profile.linkedin_url)}" target="_blank" rel="noopener noreferrer" class="mini-link" data-cursor="OPEN ↗">LinkedIn ↗</a>
        </div>
        <div class="feed-list">
          ${releases
            .map(
              (rel) => `
            <a href="${esc(rel.url)}" class="feed-item" data-cursor="VIEW">
              <div class="feed-item-top">
                <span class="feed-item-title">${esc(rel.repo)} <span style="color:var(--accent-primary); font-family:var(--font-mono); font-size:0.78rem;">${esc(rel.version)}</span></span>
                <span class="feed-item-meta">${esc(rel.date)}</span>
              </div>
              <p class="feed-item-desc">${esc(rel.summary)}</p>
            </a>
          `
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  container.querySelector('#refresh-feeds-btn')?.addEventListener('click', onRefresh);
}

export function renderContactAndFooter(
  contactEl: HTMLElement,
  footerEl: HTMLElement,
  cv: CvData
): void {
  const { profile } = cv;
  const pdfFilename = `${profile.name.replace(/\s+/g, '-')}-CV.pdf`;

  const primaryContact = profile.email || profile.phone || profile.linkedin_url;
  const primaryAction = profile.email ? 'copy-email' : 'copy-phone';
  const primaryBtnLabel = profile.email ? 'Copy Email Address' : 'Copy Phone Number';

  contactEl.innerHTML = `
    <div class="glass-card contact-card" data-reveal>
      <div class="section-eyebrow">06 // Contact &amp; Direct Links</div>
      <h2 class="section-title" style="margin-top: 12px;">Let’s build <span class="serif-accent">intelligent</span> systems.</h2>
      <p class="section-lead" style="margin-top: 10px;">
        ${esc(profile.availability)} · Based in ${esc(profile.location)} (${esc(profile.timezone)}).
      </p>

      <button type="button" class="contact-email-btn" data-action="${primaryAction}" data-cursor="COPY" title="Click to copy contact">
        ${esc(primaryContact)}
      </button>

      <div class="contact-cta-row">
        <button type="button" class="btn btn-primary" data-action="${primaryAction}" data-magnetic data-cursor="COPY">
          ${primaryBtnLabel}
        </button>
        <a href="${esc(profile.linkedin_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" data-magnetic data-cursor="OPEN ↗">
          Connect on LinkedIn ↗
        </a>
        <button type="button" class="btn btn-secondary" data-action="open-terminal" data-magnetic data-cursor="ASK">
          &gt;_ Ask My CV
        </button>
        <a href="./resume.pdf" download="${esc(pdfFilename)}" class="btn btn-ghost" data-magnetic data-cursor="PDF">
          Download PDF Resume
        </a>
      </div>

      <div class="contact-links-row">
        ${profile.phone ? `<a href="tel:${esc(profile.phone.replace(/\s+/g, ''))}" class="mini-link" data-cursor="CALL">${esc(profile.phone)}</a>` : ''}
        <a href="${esc(profile.linkedin_url)}" target="_blank" rel="noopener noreferrer" class="mini-link" data-cursor="OPEN ↗">LinkedIn ↗</a>
        ${profile.github_url ? `<a href="${esc(profile.github_url)}" target="_blank" rel="noopener noreferrer" class="mini-link" data-cursor="OPEN ↗">GitHub (@${esc(profile.github_username || 'github')}) ↗</a>` : ''}
        ${profile.x_url ? `<a href="${esc(profile.x_url)}" target="_blank" rel="noopener noreferrer" class="mini-link" data-cursor="OPEN ↗">X / Twitter ↗</a>` : ''}
        <a href="./cv.json" target="_blank" rel="noopener noreferrer" class="mini-link" data-cursor="JSON">Raw cv.json ↗</a>
      </div>
    </div>
  `;

  const year = new Date().getFullYear();
  footerEl.innerHTML = `
    <span>© ${year} ${esc(profile.name)} · Single-source <code>cv.toml</code> → Web + Typst PDF</span>
    <span>Engineered with Rust · WebAssembly · Raymarched wgpu / WGSL</span>
  `;
}
