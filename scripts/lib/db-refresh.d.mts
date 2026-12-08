type Branch = { id: string; name: string; parent_id?: string | null; default?: boolean; primary?: boolean; protected?: boolean };
type Endpoint = { id: string; branch_id: string; host?: string; type?: string };
type Operation = { id: string; action?: string; status: string; error?: string };

export function planRefresh<B extends Branch>(input: {
  url: string | undefined;
  testUrl: string | undefined;
  live: string | undefined;
  branches: B[];
  endpoints: Endpoint[];
}): { branch: B; parent: B; error?: undefined } | { error: string; branch?: undefined; parent?: undefined };
export function operationsDone(operations: Operation[]): string | null;
