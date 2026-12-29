/** The player's secret token from an Authorization header. */
export const tokenIn = (authorization: string | undefined): string | undefined =>
  authorization?.replace(/^Bearer /, '');
