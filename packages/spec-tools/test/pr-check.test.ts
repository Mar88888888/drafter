import { describe, expect, it } from 'vitest';
import { checkPullRequest, type PullRequest } from '../src/pr-check.ts';
import { FEATURE_PATH, featureWith, specFiles } from './fixtures.ts';

const approved = featureWith('status: draft', 'status: approved');
const implemented = featureWith('status: draft', 'status: implemented');
const specsWith = (feature: string) => specFiles({ [FEATURE_PATH]: feature });

/** By default the feature is approved on main and the PR leaves specs/ alone. */
function check(pr: Partial<PullRequest>): string[] {
  const specs = specsWith(approved);
  return checkPullRequest({
    title: 'A change',
    body: '',
    labels: [],
    changedPaths: [],
    specsBefore: specs,
    specsAfter: specs,
    specsOnMain: specs,
    ...pr,
  });
}

describe('specs and code in one PR', () => {
  const code = 'packages/domain/src/turns.ts';
  const mixed = { body: 'FTR-DRAFT-1', changedPaths: [FEATURE_PATH, code] };

  it('accepts a PR that only changes specs, whatever feature it names', () => {
    expect(
      check({
        body: 'Adds FTR-NEW-1',
        changedPaths: [FEATURE_PATH],
        specsAfter: specsWith(implemented),
      }),
    ).toEqual([]);
  });

  it('accepts a status change from approved to implemented', () => {
    expect(check({ ...mixed, specsAfter: specsWith(implemented) })).toEqual([]);
  });

  it.each([
    ['another field changes too', specsWith(implemented.replace('Take turns', 'Turns'))],
    ['the status is unchanged', specsWith(approved.replace('Take turns', 'Turns'))],
    ['the file is deleted', new Map()],
    ['the file is invalid', specsWith('id: [')],
  ])('rejects a mixed PR when %s', (_, specsAfter) => {
    expect(check({ ...mixed, specsAfter }).join()).toContain('changes together with code');
  });

  it('rejects a jump from draft to implemented', () => {
    const problems = check({
      ...mixed,
      specsBefore: specFiles(),
      specsAfter: specsWith(implemented),
    });
    expect(problems.join()).toContain('changes together with code');
  });

  it('counts any file outside specs/ as code', () => {
    const problems = check({
      changedPaths: [FEATURE_PATH, 'README.md'],
      specsAfter: specsWith(approved.replace('Take turns', 'Turns')),
    });
    expect(problems).toHaveLength(1);
  });
});

describe('feature IDs', () => {
  it.each(['apps/web/src/App.tsx', 'packages/domain/src/turns.ts'])(
    'are required for %s',
    (path) => {
      expect(check({ changedPaths: [path] })).toHaveLength(1);
      expect(check({ changedPaths: [path], title: 'FTR-DRAFT-1: turns' })).toEqual([]);
      expect(check({ changedPaths: [path], body: 'Implements FTR-DRAFT-1-S1' })).toEqual([]);
      expect(check({ changedPaths: [path], labels: ['no-spec'] })).toEqual([]);
    },
  );

  it('are not required for other files', () => {
    expect(check({ changedPaths: ['README.md'] })).toEqual([]);
  });

  it("don't count inside an HTML comment", () => {
    const body = '<!-- e.g. FTR-DRAFT-1 -->';
    expect(check({ changedPaths: ['apps/api/src/main.ts'], body })).toHaveLength(1);
  });

  it('must be approved or implemented on main', () => {
    const pr = { changedPaths: ['apps/api/src/main.ts'], body: 'FTR-DRAFT-1' };
    expect(check({ ...pr, specsOnMain: specsWith(implemented) })).toEqual([]);
    expect(check({ ...pr, specsOnMain: specFiles() })).toEqual([
      'FTR-DRAFT-1 is still a draft on main.',
    ]);
    expect(check({ ...pr, body: 'FTR-DRAFT-12' })).toEqual(["FTR-DRAFT-12 doesn't exist on main."]);
  });

  it("can't be approved by the PR's own branch", () => {
    const pr = { changedPaths: ['apps/api/src/main.ts'], body: 'FTR-DRAFT-1' };
    expect(
      check({ ...pr, specsAfter: specsWith(approved), specsOnMain: specFiles() }),
    ).toHaveLength(1);
  });
});

describe('changes to the checks themselves', () => {
  const body = '- **Stricter:** skipped tests no longer count\n- **Looser:** nothing';
  const valid = { labels: ['no-spec'], body };

  it.each([
    'packages/spec-tools/src/check.ts',
    '.github/workflows/ci.yml',
    '.claude/settings.json',
    'CLAUDE.md',
    'eslint.config.js',
    'vitest.config.ts',
  ])('protects %s', (path) => {
    expect(check({ ...valid, changedPaths: [path] })).toEqual([]);
    expect(check({ ...valid, changedPaths: [path, 'README.md'] }).join()).toContain('Split it');
    expect(check({ ...valid, changedPaths: [path], labels: [] }).join()).toContain('no-spec label');
    expect(check({ ...valid, changedPaths: [path], body: '' })).toHaveLength(2);
  });

  it.each(['package.json', 'docs/eslint.config.js', 'apps/web/vite.config.ts'])(
    "doesn't protect %s",
    (path) => {
      const problems = check({ changedPaths: [path], labels: ['no-spec'] });
      expect(problems).toEqual([]);
    },
  );

  it('may change several protected files together', () => {
    expect(check({ ...valid, changedPaths: ['CLAUDE.md', '.claude/settings.json'] })).toEqual([]);
  });

  it("can't include a status change", () => {
    const problems = check({
      ...valid,
      changedPaths: ['CLAUDE.md', FEATURE_PATH],
      specsAfter: specsWith(implemented),
    });
    expect(problems.join()).toContain('Split it');
  });

  it.each([
    'Stricter: a rule\nLooser:',
    'Stricter:\nLooser: a rule',
    '**Stricter:**\n**Looser:** a rule',
  ])('rejects an empty field in %j', (text) => {
    expect(check({ ...valid, changedPaths: ['CLAUDE.md'], body: text })).toHaveLength(1);
  });
});
