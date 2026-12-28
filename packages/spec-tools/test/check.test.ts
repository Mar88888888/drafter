import { describe, expect, it } from 'vitest';
import { checkSpecs } from '../src/check.ts';
import { FEATURE, FEATURE_PATH, featureWith, specFiles } from './fixtures.ts';

function messages(overrides: Record<string, string> = {}, testedIds: string[] = []): string[] {
  return checkSpecs(specFiles(overrides), new Set(testedIds)).map(({ message }) => message);
}

const withFeature = (content: string, testedIds: string[] = []): string[] =>
  messages({ [FEATURE_PATH]: content }, testedIds);

describe('checkSpecs', () => {
  it('accepts valid specs', () => {
    expect(messages()).toEqual([]);
  });

  describe('schema', () => {
    it.each([
      ['an unknown key', featureWith('title:', 'extra: 1\ntitle:'), 'extra'],
      ['a missing key', featureWith('title: Take turns\n', ''), 'title'],
      ['an unknown status', featureWith('status: draft', 'status: done'), 'status'],
      ['a malformed ID', featureWith('id: FTR-DRAFT-1\n', 'id: draft-1\n'), 'id'],
      [
        'a statement in other words',
        featureWith('The system must', 'We should'),
        'statements.0.text',
      ],
      ['a model check without a property', featureWith(/\n +property: .*/, ''), 'property'],
      ['an unknown kind', featureWith('kind: decision', 'kind: idea'), 'kind'],
      ['invalid YAML', 'id: [', ''],
      ['a repeated key', featureWith('title:', 'title: Twice\ntitle:'), 'unique'],
    ])('rejects %s', (_, content, expected) => {
      const found = withFeature(content);
      expect(found).not.toEqual([]);
      expect(found.join('\n')).toContain(expected);
    });

    it('rejects a file in an unexpected place', () => {
      expect(messages({ 'specs/notes.yaml': 'a: 1' })[0]).toContain('unexpected file');
    });

    it('rejects a missing spec.yaml', () => {
      const files = new Map(specFiles());
      files.delete('specs/spec.yaml');
      const found = checkSpecs(files, new Set()).map(({ message }) => message);
      expect(found).toContain('file is missing');
    });
  });

  describe('IDs and references', () => {
    it('rejects a duplicate ID', () => {
      const found = messages({ 'specs/intents/draft/features/copy.yaml': FEATURE });
      expect(found.some((message) => message.startsWith('FTR-DRAFT-1 is a duplicate'))).toBe(true);
    });

    it('rejects a feature that points to an unknown intent', () => {
      expect(withFeature(featureWith('INT-DRAFT', 'INT-OTHER'))).toEqual([
        "FTR-DRAFT-1 points to INT-OTHER, which doesn't exist",
      ]);
    });

    it("rejects a feature in another intent's folder", () => {
      const other = 'id: INT-ROOM\nspec: SPC-DRAFTER\ntitle: Room\nwhy: To meet\n';
      const found = messages({
        'specs/intents/room/intent.yaml': other,
        [FEATURE_PATH]: featureWith('INT-DRAFT', 'INT-ROOM'),
      });
      expect(found).toEqual(["FTR-DRAFT-1 belongs to INT-ROOM, but is in another intent's folder"]);
    });

    it('rejects an intent that points to an unknown spec', () => {
      const intent = 'id: INT-DRAFT\nspec: SPC-OTHER\ntitle: Draft\nwhy: It is fun\n';
      expect(messages({ 'specs/intents/draft/intent.yaml': intent })).toEqual([
        "INT-DRAFT points to SPC-OTHER, which doesn't exist",
      ]);
    });

    it('rejects a diagram that explains an unknown statement', () => {
      expect(withFeature(featureWith('[FTR-DRAFT-1-S1]', '[FTR-DRAFT-1-S9]'))).toEqual([
        "FTR-DRAFT-1-D1 explains FTR-DRAFT-1-S9, which doesn't exist in FTR-DRAFT-1",
      ]);
    });

    it("rejects an ID that doesn't start with its parent's ID", () => {
      expect(withFeature(featureWith('FTR-DRAFT-1-C1', 'FTR-DRAFT-2-C1'))).toEqual([
        "FTR-DRAFT-2-C1 must start with its parent's ID, FTR-DRAFT-1",
      ]);
    });
  });

  describe('completeness', () => {
    it('rejects a statement without a test case', () => {
      const content = featureWith(/ +test_cases:[\s\S]*?(?=considerations:)/, '');
      expect(withFeature(content)).toEqual(['FTR-DRAFT-1-S1 has no test case']);
    });

    it('rejects a test case without verify', () => {
      const content = featureWith(/ +verify:[\s\S]*?(?=considerations:)/, '');
      expect(withFeature(content)).toEqual(['FTR-DRAFT-1-S1-T1 has no verify']);
    });

    it('rejects a diagram that explains nothing', () => {
      expect(withFeature(featureWith('[FTR-DRAFT-1-S1]', '[]'))).toEqual([
        'FTR-DRAFT-1-D1 explains no statement',
      ]);
    });
  });

  describe('status', () => {
    const tested = ['FTR-DRAFT-1-S1-T1'];
    const withQuestion = featureWith('kind: decision', 'kind: question');

    it('accepts an open question in a draft', () => {
      expect(withFeature(withQuestion)).toEqual([]);
    });

    it.each(['approved', 'implemented'])('rejects an open question when %s', (status) => {
      const content = withQuestion.replace('status: draft', `status: ${status}`);
      expect(withFeature(content, tested)).toEqual([
        `FTR-DRAFT-1 is ${status}, but FTR-DRAFT-1-C1 is still an open question`,
      ]);
    });

    it('accepts an approved feature without tests', () => {
      expect(withFeature(featureWith('status: draft', 'status: approved'))).toEqual([]);
    });

    it('requires a test for every test case of an implemented feature', () => {
      const content = featureWith('status: draft', 'status: implemented');
      expect(withFeature(content, tested)).toEqual([]);
      expect(withFeature(content)).toEqual([
        'FTR-DRAFT-1-S1-T1 is implemented, but no active test has this ID in its name',
      ]);
    });
  });
});
