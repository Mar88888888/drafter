import type { Files } from '../src/load.ts';

export const FEATURE_PATH = 'specs/intents/draft/features/turns.yaml';

export const FEATURE = `id: FTR-DRAFT-1
intent: INT-DRAFT
title: Take turns
status: draft
statements:
  - id: FTR-DRAFT-1-S1
    text: The system must reject a pick out of turn.
    test_cases:
      - id: FTR-DRAFT-1-S1-T1
        given: It is player A's turn
        when: Player B picks a card
        then: The pick is rejected
        verify:
          - type: test
          - type: model_check
            property: No player ever picks out of turn
considerations:
  - id: FTR-DRAFT-1-C1
    kind: decision
    text: Player A goes first.
diagrams:
  - id: FTR-DRAFT-1-D1
    title: Turns
    explains: [FTR-DRAFT-1-S1]
    mermaid: |
      stateDiagram-v2
        A --> B
`;

/** A valid set of specs, with optional files added or replaced. */
export function specFiles(overrides: Record<string, string> = {}): Files {
  return new Map(
    Object.entries({
      'specs/spec.yaml': 'id: SPC-DRAFTER\ntitle: Drafter\ndescription: A game\n',
      'specs/intents/draft/intent.yaml':
        'id: INT-DRAFT\nspec: SPC-DRAFTER\ntitle: Draft\nwhy: It is fun\n',
      [FEATURE_PATH]: FEATURE,
      ...overrides,
    }),
  );
}

/** The valid feature with one piece of text replaced. */
export function featureWith(search: string | RegExp, replacement: string): string {
  const changed = FEATURE.replace(search, replacement);
  if (changed === FEATURE) throw new Error(`Fixture has no ${String(search)}`);
  return changed;
}
