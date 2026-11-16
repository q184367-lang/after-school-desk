/** Client aborts a daily AI request after this long. */
export const CLIENT_AI_TIMEOUT_MS = 35_000;
/**
 * Server budget for the first attempt plus one retry.
 * Stays under the client abort so a slow retry still returns the template.
 */
export const SERVER_AI_BUDGET_MS = 30_000;
