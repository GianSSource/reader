// Treat malformed preferences as missing without clearing the rest of the profile.
export function readObject<K extends string>(
  raw: string | undefined,
  defaults: Record<K, string>,
  valid: (s: string) => boolean,
): Record<K, string> {
  try {
    const v = JSON.parse(raw || "null");
    if (!v || typeof v !== "object") return { ...defaults };
    const result = { ...defaults };
    for (const key of Object.keys(defaults) as K[]) {
      if (typeof v[key] === "string" && valid(v[key])) result[key] = v[key];
    }
    return result;
  } catch {
    return { ...defaults };
  }
}
