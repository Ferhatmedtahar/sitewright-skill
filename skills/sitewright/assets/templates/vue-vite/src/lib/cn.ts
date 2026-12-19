/** Join class names, skipping falsy values. Keeps original captured class names intact. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
