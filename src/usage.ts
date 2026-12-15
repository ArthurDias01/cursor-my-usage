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

export function sessionValue(input: string): string | undefined {
  const value = input.trim().replace(/^WorkosCursorSessionToken=/, '');
  return /^[A-Za-z0-9._~%+=:/|-]+$/.test(value) && /::|%3A%3A/i.test(value) ? value : undefined;
}

export async function fetchUsage(auth: { session: string } | { token: string }): Promise<Usage | null> {
  const options = { redirect: 'error', signal: AbortSignal.timeout(15000) } as const;
  const response = 'session' in auth
    ? await fetch('https://cursor.com/api/usage-summary', {
        ...options,
        headers: { Cookie: 'WorkosCursorSessionToken=' + auth.session }
      })
    : await fetch('https://api2.cursor.sh/aiserver.v1.DashboardService/GetCurrentPeriodUsage', {
        ...options,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Connect-Protocol-Version': '1',
          Authorization: 'Bearer ' + auth.token
        },
        body: '{}'
      });

  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error('Cursor returned HTTP ' + response.status);
  return parseUsage(await response.json());
}
