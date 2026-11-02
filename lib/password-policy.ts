// bcrypt only considers the first 72 UTF-8 bytes. Reject longer inputs rather than silently truncating them.
export function isValidPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 8 && Buffer.byteLength(value, "utf8") <= 72 && value.trim().length > 0;
}
