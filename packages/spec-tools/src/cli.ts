import { execFileSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkSpecs } from './check.ts';
import type { Files } from './load.ts';
import { checkPullRequest } from './pr-check.ts';
import { findTestedIds } from './test-names.ts';

const root = resolve(import.meta.dirname, '../../..');

function readFiles(patterns: string[]): Files {
  const paths = globSync(patterns, {
    cwd: root,
    exclude: (path) => /(^|[\\/])(node_modules|dist)$/.test(path),
  });
  return new Map(
    paths
      .map((path) => path.replaceAll('\\', '/'))
      .sort()
      .map((path) => [path, readFileSync(resolve(root, path), 'utf8')]),
  );
}

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

const listPaths = (output: string): string[] => output.split('\0').filter((path) => path !== '');

function readSpecsAt(commit: string): Files {
  const paths = listPaths(git('ls-tree', '-r', '-z', '--name-only', commit, '--', 'specs/'));
  return new Map(paths.map((path) => [path, git('show', `${commit}:${path}`)]));
}

function env(name: string): string {
  const value = process.env[name];
  if (value === undefined) throw new Error(`Set ${name}`);
  return value;
}

function runSpecCheck(): string[] {
  const specs = readFiles(['specs/**/*.{yaml,yml}']);
  // spec-tools is left out: its tests cover the checks, not a feature.
  const tests = readFiles(['{apps,packages/domain}/**/*.{test,spec}.{ts,tsx}']);
  return checkSpecs(specs, findTestedIds(tests)).map(({ path, message }) => `${path}: ${message}`);
}

function runPullRequestCheck(): string[] {
  const main = env('MAIN_REF');
  const head = env('HEAD_REF');
  const mergeBase = git('merge-base', main, head).trim();

  return checkPullRequest({
    title: env('PR_TITLE'),
    body: env('PR_BODY'),
    labels: JSON.parse(env('PR_LABELS')) as string[],
    changedPaths: listPaths(git('diff', '-z', '--name-only', '--no-renames', mergeBase, head)),
    specsBefore: readSpecsAt(mergeBase),
    specsAfter: readSpecsAt(head),
    specsOnMain: readSpecsAt(main),
  });
}

const commands: Record<string, () => string[]> = { check: runSpecCheck, pr: runPullRequestCheck };
const name = process.argv[2] ?? '';
const command = commands[name];
if (!command)
  throw new Error(`Unknown command "${name}". Use one of: ${Object.keys(commands).join(', ')}`);

const problems = command();
for (const problem of problems) console.error(`✗ ${problem}`);
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s) found.`);
  process.exitCode = 1;
} else {
  console.log(`✓ ${name}: no problems found`);
}
