import { loadSpecs, type Files, type Problem } from './load.ts';
import type { Feature } from './schema.ts';

/** Every rule of `pnpm spec:check`. `testedIds` are the test case IDs found in test names. */
export function checkSpecs(files: Files, testedIds: ReadonlySet<string>): Problem[] {
  const { specs, intents, features, problems } = loadSpecs(files);

  if (!files.has('specs/spec.yaml')) {
    problems.push({ path: 'specs/spec.yaml', message: 'file is missing' });
  }

  const pathById = new Map<string, string>();
  const register = (path: string, id: string): void => {
    const firstPath = pathById.get(id);
    if (firstPath === undefined) pathById.set(id, path);
    else
      problems.push({ path, message: `${id} is a duplicate, it is already used in ${firstPath}` });
  };
  for (const { path, value } of [...specs, ...intents]) register(path, value.id);
  for (const { path, value } of features) {
    for (const id of idsIn(value)) register(path, id);
  }

  for (const { path, value: intent } of intents) {
    if (!pathById.has(intent.spec)) {
      problems.push({
        path,
        message: `${intent.id} points to ${intent.spec}, which doesn't exist`,
      });
    }
  }

  for (const { path, value: feature } of features) {
    const report = (message: string): void => void problems.push({ path, message });

    const intentPath = pathById.get(feature.intent);
    if (intentPath === undefined) {
      report(`${feature.id} points to ${feature.intent}, which doesn't exist`);
    } else if (intentPath !== path.replace(/features\/[^/]+$/, 'intent.yaml')) {
      report(`${feature.id} belongs to ${feature.intent}, but is in another intent's folder`);
    }

    checkFeature(feature, testedIds, report);
  }

  return problems;
}

function idsIn(feature: Feature): string[] {
  return [
    feature.id,
    ...feature.statements.flatMap((statement) => [
      statement.id,
      ...statement.test_cases.map((testCase) => testCase.id),
    ]),
    ...feature.considerations.map((consideration) => consideration.id),
    ...feature.diagrams.map((diagram) => diagram.id),
  ];
}

function checkFeature(
  feature: Feature,
  testedIds: ReadonlySet<string>,
  report: (message: string) => void,
): void {
  const checkParent = (id: string, parentId: string): void => {
    if (!id.startsWith(`${parentId}-`))
      report(`${id} must start with its parent's ID, ${parentId}`);
  };

  for (const statement of feature.statements) {
    checkParent(statement.id, feature.id);
    if (statement.test_cases.length === 0) report(`${statement.id} has no test case`);

    for (const testCase of statement.test_cases) {
      checkParent(testCase.id, statement.id);
      if (testCase.verify.length === 0) report(`${testCase.id} has no verify`);
      if (feature.status === 'implemented' && !testedIds.has(testCase.id)) {
        report(`${testCase.id} is implemented, but no active test has this ID in its name`);
      }
    }
  }

  for (const consideration of feature.considerations) {
    checkParent(consideration.id, feature.id);
    if (consideration.kind === 'question' && feature.status !== 'draft') {
      report(
        `${feature.id} is ${feature.status}, but ${consideration.id} is still an open question`,
      );
    }
  }

  const statementIds = new Set(feature.statements.map((statement) => statement.id));
  for (const diagram of feature.diagrams) {
    checkParent(diagram.id, feature.id);
    if (diagram.explains.length === 0) report(`${diagram.id} explains no statement`);
    for (const id of diagram.explains) {
      if (!statementIds.has(id)) {
        report(`${diagram.id} explains ${id}, which doesn't exist in ${feature.id}`);
      }
    }
  }
}
