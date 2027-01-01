#!/usr/bin/env node
/**
 * Single-source CV compiler:
 *   cv.toml -> web/src/generated/cv-data.ts
 *           -> web/public/cv.json
 *           -> resume/cv-generated.json -> (typst) -> web/public/resume.pdf
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');
const webDir = path.resolve(rootDir, 'web');
const resumeDir = path.resolve(rootDir, 'resume');
const tomlPath = path.join(rootDir, 'cv.toml');

const require = createRequire(import.meta.url);
const { parse } = require(path.join(webDir, 'node_modules/smol-toml'));

function validateCv(cv) {
  const requiredTop = ['profile', 'experience', 'projects', 'skills', 'education'];
  for (const key of requiredTop) {
    if (!cv[key]) {
      throw new Error(`cv.toml is missing required section: [${key}]`);
    }
  }
  const requiredProfile = ['name', 'role', 'headline'];
  for (const key of requiredProfile) {
    if (!cv.profile[key]) {
      throw new Error(`cv.toml [profile] is missing required field: ${key}`);
    }
  }
}

function main() {
  if (!fs.existsSync(tomlPath)) {
    throw new Error(`Could not find cv.toml at ${tomlPath}`);
  }

  const rawToml = fs.readFileSync(tomlPath, 'utf8');
  const cv = parse(rawToml);
  validateCv(cv);

  const generatedAt = new Date().toISOString();
  const payload = {
    ...cv,
    meta: {
      generatedAt,
      source: 'cv.toml',
    },
  };

  // 1. Emit typed TypeScript module for zero-latency bundle inclusion
  const genDir = path.join(webDir, 'src', 'generated');
  fs.mkdirSync(genDir, { recursive: true });
  const tsPath = path.join(genDir, 'cv-data.ts');
  const tsContent = `// AUTO-GENERATED from cv.toml — do not edit manually.
// Run \`npm run build:cv\` after editing cv.toml.

export interface MetricItem {
  value: string;
  label: string;
  detail: string;
}

export interface ExperienceItem {
  org: string;
  role: string;
  location: string;
  period: string;
  tag: string;
  summary: string;
  highlights: string[];
  stack: string[];
}

export interface ProjectItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  year: string;
  venue: string;
  metric: string;
  featured: boolean;
  cluster_hue: number;
  summary: string;
  overview: string;
  architecture: string[];
  results: string[];
  tags: string[];
  code_url?: string;
  demo_url?: string;
}

export interface SkillEntry {
  name: string;
  tier: 'core' | 'strong';
}

export interface SkillGroup {
  group: string;
  description: string;
  items: SkillEntry[];
}

export interface EducationItem {
  institution: string;
  degree: string;
  period: string;
  location: string;
  focus: string;
  honors?: string;
}

export interface AwardItem {
  title: string;
  issuer: string;
  year: string;
  detail: string;
}

export interface GithubRepoSnapshot {
  name: string;
  description: string;
  language: string;
  stars: number;
  updated: string;
  url: string;
}

export interface ReleaseItemSnapshot {
  version: string;
  repo: string;
  date: string;
  summary: string;
  url: string;
}

export interface CvData {
  profile: {
    name: string;
    monogram: string;
    role: string;
    headline: string;
    subheadline: string;
    location: string;
    timezone: string;
    availability: string;
    phone?: string;
    email: string;
    website: string;
    booking_url: string;
    github_username: string;
    github_url: string;
    linkedin_url: string;
    x_url: string;
    summary: string;
    interests?: string[];
  };
  metrics: MetricItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  skills: SkillGroup[];
  education: EducationItem[];
  awards: AwardItem[];
  feeds: {
    github_live: boolean;
    github_repos: GithubRepoSnapshot[];
    releases: ReleaseItemSnapshot[];
  };
  audio?: {
    default_url?: string;
  };
  meta: {
    generatedAt: string;
    source: string;
  };
}

export const CV_DATA: CvData = ${JSON.stringify(payload, null, 2)};
`;
  fs.writeFileSync(tsPath, tsContent, 'utf8');

  // 2. Emit public cv.json for machine-readable / recruiter ATS parsers
  const publicDir = path.join(webDir, 'public');
  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(
    path.join(publicDir, 'cv.json'),
    JSON.stringify(payload, null, 2) + '\n',
    'utf8'
  );

  // 3. Emit JSON for Typst & compile web/public/resume.pdf
  fs.mkdirSync(resumeDir, { recursive: true });
  const typstJsonPath = path.join(resumeDir, 'cv-generated.json');
  fs.writeFileSync(typstJsonPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');

  const typPath = path.join(resumeDir, 'resume.typ');
  const pdfOutPath = path.join(publicDir, 'resume.pdf');

  if (fs.existsSync(typPath)) {
    try {
      execFileSync('typst', ['compile', typPath, pdfOutPath], {
        stdio: 'pipe',
      });
      const stats = fs.statSync(pdfOutPath);
      console.log(
        `[build-cv] Generated cv-data.ts, cv.json, and resume.pdf (${(stats.size / 1024).toFixed(1)} KB via Typst)`
      );
    } catch (err) {
      console.warn(
        `[build-cv] Typst compile skipped or failed (${err.message}). Web JSON/TS still generated cleanly.`
      );
    }
  } else {
    console.log('[build-cv] Generated cv-data.ts and cv.json.');
  }
}

main();
