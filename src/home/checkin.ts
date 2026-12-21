/** Whether a check-in has reached its target for the day. */
export function isCheckinDone(count: unknown, target: unknown): boolean {
    const required = Math.max(1, Math.floor(Number(target) || 1));
    const have = Math.max(0, Math.floor(Number(count) || 0));
    return have >= required;
}
