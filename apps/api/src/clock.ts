/** Tells the current time. Tests pass their own. */
export type Clock = () => Date;

/** Injection token for the clock. */
export const CLOCK = Symbol('CLOCK');
