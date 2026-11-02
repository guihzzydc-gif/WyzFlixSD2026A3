// All token issuers must fail closed, including routes that do not import auth.ts.
const secret = process.env["JWT_SECRET"];
if (!secret || secret.length < 32) {
  throw new Error("JWT_SECRET must contain at least 32 characters.");
}
export const jwtKey = new TextEncoder().encode(secret);
