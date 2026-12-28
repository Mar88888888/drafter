import ts from 'typescript';
import type { Files } from './load.ts';

const TEST_CASE_ID_IN_TEXT = /(?<![\w-])FTR-[A-Z]+-\d+-S\d+-T\d+(?![\w-])/g;
const INACTIVE = new Set(['skip', 'skipIf', 'runIf', 'todo']);

/**
 * Finds the test case IDs in the names of `it(...)` and `test(...)` calls.
 * Skipped and todo tests don't count, and neither do IDs in comments, `describe` names or test bodies.
 */
export function findTestedIds(files: Files): Set<string> {
  const ids = new Set<string>();

  for (const [path, content] of files) {
    const kind = path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true, kind);

    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const [root, ...modifiers] = calleeNames(node.expression);
        const isSuite = root === 'describe' || root === 'suite';
        const isTest = root === 'it' || root === 'test';
        if (isSuite || isTest) {
          if (modifiers.some((modifier) => INACTIVE.has(modifier))) return;
          if (isTest) {
            for (const id of nameOf(node).match(TEST_CASE_ID_IN_TEXT) ?? []) ids.add(id);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  return ids;
}

/** `it.each(cases)` and `it.skip` become ['it', 'each'] and ['it', 'skip']. */
function calleeNames(callee: ts.Expression): string[] {
  if (ts.isIdentifier(callee)) return [callee.text];
  if (ts.isPropertyAccessExpression(callee)) {
    return [...calleeNames(callee.expression), callee.name.text];
  }
  if (ts.isCallExpression(callee)) return calleeNames(callee.expression);
  if (ts.isTaggedTemplateExpression(callee)) return calleeNames(callee.tag);
  return [];
}

function nameOf(call: ts.CallExpression): string {
  const name = call.arguments[0];
  if (!name) return '';
  if (ts.isStringLiteralLike(name)) return name.text;
  if (ts.isTemplateExpression(name)) {
    return [name.head.text, ...name.templateSpans.map((span) => span.literal.text)].join('${}');
  }
  return '';
}
