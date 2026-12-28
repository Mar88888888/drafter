import { isDeepStrictEqual } from 'node:util';
import { parse } from 'yaml';
import type { Files } from './load.ts';
import { loadSpecs } from './load.ts';

export interface PullRequest {
  title: string;
  body: string;
  labels: readonly string[];
  /** Every added, changed or deleted path. A rename counts as both paths. */
  changedPaths: readonly string[];
  /** `specs/` where the PR branched off, and at its head. */
  specsBefore: Files;
  specsAfter: Files;
  /** `specs/` on `main` right now. */
  specsOnMain: Files;
}

const FEATURE_ID_IN_TEXT = /(?<![\w-])FTR-[A-Z]+-\d+(?!\d)/g;
const NO_SPEC = 'no-spec';

const isSpec = (path: string): boolean => path.startsWith('specs/');
const isProductCode = (path: string): boolean => /^(apps|packages\/domain)\//.test(path);
const PROTECTED_FOLDERS = ['packages/spec-tools/', '.github/', '.claude/'];
const PROTECTED_FILES = ['CLAUDE.md', 'eslint.config.js', 'vitest.config.ts'];
const isProtected = (path: string): boolean =>
  PROTECTED_FILES.includes(path) || PROTECTED_FOLDERS.some((folder) => path.startsWith(folder));

/** Every rule of the PR check. Returns one message per broken rule. */
export function checkPullRequest(pr: PullRequest): string[] {
  const problems: string[] = [];
  const text = `${pr.title}\n${pr.body.replace(/<!--[\s\S]*?(-->|$)/g, '')}`;
  const featureIds = [...new Set(text.match(FEATURE_ID_IN_TEXT) ?? [])];
  const hasNoSpecLabel = pr.labels.includes(NO_SPEC);

  const specPaths = pr.changedPaths.filter(isSpec);
  const otherPaths = pr.changedPaths.filter((path) => !isSpec(path));
  const protectedPaths = pr.changedPaths.filter(isProtected);

  if (otherPaths.length > 0) {
    for (const path of specPaths) {
      if (!isImplementedFlip(pr.specsBefore.get(path), pr.specsAfter.get(path))) {
        problems.push(
          `${path} changes together with code. A code PR may only change a feature's status from approved to implemented; put other spec changes in their own PR.`,
        );
      }
    }

    const statusOnMain = new Map(
      loadSpecs(pr.specsOnMain).features.map(({ value }) => [value.id, value.status]),
    );
    for (const id of featureIds) {
      const status = statusOnMain.get(id);
      if (status === undefined) problems.push(`${id} doesn't exist on main.`);
      else if (status === 'draft') problems.push(`${id} is still a draft on main.`);
    }
  }

  if (pr.changedPaths.some(isProductCode) && featureIds.length === 0 && !hasNoSpecLabel) {
    problems.push(
      `This PR changes apps/ or packages/domain. Name the feature ID in the title or description, or add the ${NO_SPEC} label if behaviour stays the same.`,
    );
  }

  if (protectedPaths.length > 0) {
    if (protectedPaths.length < pr.changedPaths.length) {
      problems.push(
        `This PR changes the checks themselves (${protectedPaths.join(', ')}) and other files. Split it: ${[...PROTECTED_FOLDERS, ...PROTECTED_FILES].join(', ')} need their own PR.`,
      );
    }
    if (!hasNoSpecLabel) {
      problems.push(`This PR changes the checks themselves, so it needs the ${NO_SPEC} label.`);
    }
    for (const field of ['Stricter', 'Looser']) {
      if (!new RegExp(`^[ \\t>*-]*${field}:[ \\t*]*[^\\s*]`, 'im').test(text)) {
        problems.push(
          `This PR changes the checks themselves, so its description needs a line "${field}: ..." (write "nothing" if that is the answer).`,
        );
      }
    }
  }

  return problems;
}

function isImplementedFlip(before: string | undefined, after: string | undefined): boolean {
  if (before === undefined || after === undefined) return false;
  try {
    const old = parse(before) as { status?: unknown } | null;
    const next = parse(after) as { status?: unknown } | null;
    return (
      old?.status === 'approved' &&
      next?.status === 'implemented' &&
      isDeepStrictEqual({ ...old, status: null }, { ...next, status: null })
    );
  } catch {
    return false;
  }
}
