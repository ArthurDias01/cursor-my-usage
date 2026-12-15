"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseUsage = parseUsage;
exports.desktopToken = desktopToken;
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
async function fetchUsage(token) {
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
    if (response.status === 401 || response.status === 403)
        return null;
    if (!response.ok)
        throw new Error('Cursor returned HTTP ' + response.status);
    return parseUsage(await response.json());
}
//# sourceMappingURL=usage.js.map