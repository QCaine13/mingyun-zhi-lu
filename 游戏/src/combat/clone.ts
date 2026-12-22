// Fast deep copy for combat states. They are plain JSON data (numbers, strings, booleans, null,
// arrays, plain objects), so a direct recursive copy does the job far cheaper than structuredClone,
// which dominated the step cost.

export function cloneState<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) out[i] = cloneState(value[i]);
    return out as T;
  }
  const out: Record<string, unknown> = {};
  for (const key in value) out[key] = cloneState((value as Record<string, unknown>)[key]);
  return out as T;
}
