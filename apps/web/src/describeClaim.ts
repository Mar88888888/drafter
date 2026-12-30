import type { Claim } from '@drafter/domain';

export const describeClaim = (claim: Claim): string =>
  claim === 'completed' ? 'completed' : 'not completed';
