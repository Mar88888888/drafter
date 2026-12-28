import { z } from 'zod';

const text = z.string().trim().min(1);

export const SPEC_ID = /^SPC-[A-Z]+$/;
export const INTENT_ID = /^INT-[A-Z]+$/;
export const FEATURE_ID = /^FTR-[A-Z]+-\d+$/;
export const STATEMENT_ID = /^FTR-[A-Z]+-\d+-S\d+$/;
export const TEST_CASE_ID = /^FTR-[A-Z]+-\d+-S\d+-T\d+$/;
export const CONSIDERATION_ID = /^FTR-[A-Z]+-\d+-C\d+$/;
export const DIAGRAM_ID = /^FTR-[A-Z]+-\d+-D\d+$/;

export const specSchema = z.strictObject({
  id: z.string().regex(SPEC_ID),
  title: text,
  description: text,
});

export const intentSchema = z.strictObject({
  id: z.string().regex(INTENT_ID),
  spec: z.string().regex(SPEC_ID),
  title: text,
  why: text,
});

const verifySchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('test') }),
  z.strictObject({ type: z.literal('model_check'), property: text }),
]);

// Lists that may not be empty default to [] here, so that check.ts can report the broken rule by ID.
const testCaseSchema = z.strictObject({
  id: z.string().regex(TEST_CASE_ID),
  given: text,
  when: text,
  then: text,
  verify: z.array(verifySchema).default([]),
});

const statementSchema = z.strictObject({
  id: z.string().regex(STATEMENT_ID),
  text: text.startsWith('The system must '),
  test_cases: z.array(testCaseSchema).default([]),
});

const considerationSchema = z.strictObject({
  id: z.string().regex(CONSIDERATION_ID),
  kind: z.enum(['tradeoff', 'risk', 'decision', 'question']),
  text,
});

const diagramSchema = z.strictObject({
  id: z.string().regex(DIAGRAM_ID),
  title: text,
  explains: z.array(z.string().regex(STATEMENT_ID)).default([]),
  mermaid: text,
});

export const featureSchema = z.strictObject({
  id: z.string().regex(FEATURE_ID),
  intent: z.string().regex(INTENT_ID),
  title: text,
  status: z.enum(['draft', 'approved', 'implemented']),
  statements: z.array(statementSchema).min(1),
  considerations: z.array(considerationSchema).default([]),
  diagrams: z.array(diagramSchema).default([]),
});

export type Spec = z.infer<typeof specSchema>;
export type Intent = z.infer<typeof intentSchema>;
export type Feature = z.infer<typeof featureSchema>;
