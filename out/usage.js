"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseUsage = parseUsage;
exports.desktopToken = desktopToken;
exports.sessionValue = sessionValue;
exports.fetchUsage = fetchUsage;
function percent(value) {
    if (typeof value === 'string' && value.trim())
        value = Number(value);
    return typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, Math.min(100, value)) : undefined;
}
function parseUsage(data) {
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
function desktopToken(value) {
    const token = value.trim();
    return token && !token.startsWith('cursor-safe-storage:') ? token : undefined;
}
function sessionValue(input) {
    const value = input.trim().replace(/^WorkosCursorSessionToken=/, '');
    return /^[A-Za-z0-9._~%+=:/|-]+$/.test(value) && /::|%3A%3A/i.test(value) ? value : undefined;
}
async function fetchUsage(auth) {
    const options = { redirect: 'error', signal: AbortSignal.timeout(15000) };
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
    if (response.status === 401 || response.status === 403)
        return null;
    if (!response.ok)
        throw new Error('Cursor returned HTTP ' + response.status);
    return parseUsage(await response.json());
}
//# sourceMappingURL=usage.js.map