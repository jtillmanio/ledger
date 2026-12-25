export function usesDatabase(text: string): boolean;
export function splitTestFiles(root?: string): { database: string[]; noDatabase: string[] };
export const NO_DATABASE_ENV: { DATABASE_URL: string; TEST_DATABASE_URL: string };
