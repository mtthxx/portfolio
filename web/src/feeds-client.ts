import type { CvData, GithubRepoSnapshot, ReleaseItemSnapshot } from './generated/cv-data';

export interface LiveFeedResult {
  githubRepos: GithubRepoSnapshot[];
  releases: ReleaseItemSnapshot[];
  liveGithub: boolean;
}

async function fetchWithTimeout(url: string, timeoutMs = 4000): Promise<Response> {
  const ctrl = new AbortController();
  const id = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    window.clearTimeout(id);
  }
}

export async function refreshLiveFeeds(cv: CvData): Promise<LiveFeedResult> {
  let githubRepos = cv.feeds.github_repos;
  const releases = cv.feeds.releases;
  let liveGithub = false;

  if (cv.feeds.github_live && cv.profile.github_username) {
    try {
      const res = await fetchWithTimeout(
        `https://api.github.com/users/${encodeURIComponent(cv.profile.github_username)}/repos?sort=updated&per_page=8`
      );
      if (res.ok) {
        const data = (await res.json()) as Array<{
          name: string;
          fork: boolean;
          description: string | null;
          language: string | null;
          stargazers_count: number;
          updated_at: string;
          html_url: string;
        }>;
        const ownRepos = Array.isArray(data) ? data.filter((r) => !r.fork) : [];
        if (ownRepos.length > 0) {
          githubRepos = ownRepos.slice(0, 3).map((r) => ({
            name: r.name,
            description: r.description ?? 'Open-source repository on GitHub.',
            language: r.language ?? 'Code',
            stars: r.stargazers_count ?? 0,
            updated: (r.updated_at ?? '').slice(0, 10),
            url: r.html_url,
          }));
          liveGithub = true;
        }
      }
    } catch {
      // Graceful fallback to cv.toml snapshot
    }
  }

  return { githubRepos, releases, liveGithub };
}
