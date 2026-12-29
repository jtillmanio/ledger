export function commandsIn(text: string, powershell?: boolean): string[][];
export function refused(command: string, powershell?: boolean, workflowOf?: (run: string) => string | null): string | null;
