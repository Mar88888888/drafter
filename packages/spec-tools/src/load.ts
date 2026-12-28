import { parseDocument } from 'yaml';
import type { z } from 'zod';
import {
  featureSchema,
  intentSchema,
  specSchema,
  type Feature,
  type Intent,
  type Spec,
} from './schema.ts';

/** Repository path (with forward slashes) to file content. */
export type Files = ReadonlyMap<string, string>;

export interface Problem {
  path: string;
  message: string;
}

export interface Located<T> {
  path: string;
  value: T;
}

export interface LoadedSpecs {
  specs: Located<Spec>[];
  intents: Located<Intent>[];
  features: Located<Feature>[];
  problems: Problem[];
}

const SPEC_PATH = /^specs\/spec\.yaml$/;
const INTENT_PATH = /^specs\/intents\/[^/]+\/intent\.yaml$/;
const FEATURE_PATH = /^specs\/intents\/[^/]+\/features\/[^/]+\.yaml$/;

export function loadSpecs(files: Files): LoadedSpecs {
  const loaded: LoadedSpecs = { specs: [], intents: [], features: [], problems: [] };

  for (const [path, content] of files) {
    if (SPEC_PATH.test(path)) {
      parseInto(loaded.specs, specSchema, path, content, loaded.problems);
    } else if (INTENT_PATH.test(path)) {
      parseInto(loaded.intents, intentSchema, path, content, loaded.problems);
    } else if (FEATURE_PATH.test(path)) {
      parseInto(loaded.features, featureSchema, path, content, loaded.problems);
    } else {
      loaded.problems.push({
        path,
        message:
          'unexpected file: use specs/spec.yaml, specs/intents/<intent>/intent.yaml or specs/intents/<intent>/features/<feature>.yaml',
      });
    }
  }

  return loaded;
}

function parseInto<T>(
  target: Located<T>[],
  schema: z.ZodType<T>,
  path: string,
  content: string,
  problems: Problem[],
): void {
  const document = parseDocument(content);
  if (document.errors.length > 0) {
    problems.push(...document.errors.map((error) => ({ path, message: error.message })));
    return;
  }

  const result = schema.safeParse(document.toJS());
  if (result.success) {
    target.push({ path, value: result.data });
    return;
  }
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'file';
    problems.push({ path, message: `${field}: ${issue.message}` });
  }
}
