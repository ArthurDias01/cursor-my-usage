export type Usage = {
  total?: number;
  cursor?: number;
  other?: number;
};

function percent(value: unknown): number | undefined {
  if (typeof value === 'string' && value.trim()) value = Number(value);
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(100, value)) : undefined;
}

export function parseUsage(data: any): Usage {
  const plan = data?.individualUsage?.plan ?? data?.individualUsage?.overall ?? data?.planUsage ?? data?.usage;
  const usage = {
    total: percent(plan?.totalPercentUsed ?? plan?.percentUsed ?? plan?.totalPercent),
    cursor: percent(plan?.autoPercentUsed ?? plan?.autoComposerPercent ?? plan?.autoPercent),
    other: percent(plan?.apiPercentUsed ?? plan?.apiPercent)
  };
  if (Object.values(usage).every(value => value === undefined)) {
    throw new Error('Cursor returned no plan percentages.');
  }
  return usage;
}

export function desktopToken(value: string): string | undefined {
  const token = value.trim();
  return token && !token.startsWith('cursor-safe-storage:') ? token : undefined;
}

export async function fetchUsage(token: string): Promise<Usage | null> {
  const response = await fetch('https://api2.cursor.sh/aiserver.v1.DashboardService/GetCurrentPeriodUsage', {
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Connect-Protocol-Version': '1',
      Authorization: 'Bearer ' + token
    },
    body: '{}'
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error('Cursor returned HTTP ' + response.status);
  return parseUsage(await response.json());
}
