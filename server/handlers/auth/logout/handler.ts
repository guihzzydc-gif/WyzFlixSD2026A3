import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { deleteSession } from "@/lib/auth";

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  await deleteSession(authorization?.startsWith("Bearer ") ? authorization.slice(7).trim() : undefined);
  return NextResponse.json({ success: true });
}
