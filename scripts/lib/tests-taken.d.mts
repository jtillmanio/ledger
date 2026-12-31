/** A pull request's file as GitHub lists it. `patch` is missing when it is too big to show. */
export type PrFile = { filename: string; previous_filename?: string; status: string; deletions?: number; patch?: string };
export function patchLines(file: PrFile, sign: "+" | "-"): string[];
export function testsTaken(files: PrFile[]): string[];
export function testsWeakened(files: PrFile[]): string[];
