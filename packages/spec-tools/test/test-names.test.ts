import { expect, it } from 'vitest';
import { findTestedIds } from '../src/test-names.ts';

const ID = 'FTR-DRAFT-1-S1-T1';
const find = (content: string): string[] => [...findTestedIds(new Map([['a.test.tsx', content]]))];

it.each([
  `it('${ID} rejects the pick', () => {});`,
  `test("${ID}: rejects the pick", () => {});`,
  `describe('turns', () => { it('${ID}', () => {}); });`,
  `it.each([1, 2])('${ID} case %i', () => {});`,
  `it.concurrent('${ID}', () => {});`,
  `for (const n of [1]) it(\`${ID} case \${n}\`, () => {});`,
])('finds the ID in %s', (content) => {
  expect(find(content)).toEqual([ID]);
});

it.each([
  `it.skip('${ID}', () => {});`,
  `it.todo('${ID}');`,
  `it.skipIf(true)('${ID}', () => {});`,
  `describe.skip('turns', () => { it('${ID}', () => {}); });`,
  `// it('${ID}', () => {});`,
  `describe('${ID}', () => { it('works', () => {}); });`,
  `it('works', () => { expect('${ID}').toBe(1); });`,
  `it('${ID}0-extra', () => {});`,
])('ignores %s', (content) => {
  expect(find(content)).toEqual([]);
});
