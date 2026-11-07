import { NextResponse } from "next/server";

// DESCONTINUADO: o WyzFlix usa exclusivamente PurinCash com PIX.
// PIX é gerado por POST /api/payments/create-pix.
export async function POST() {
  return NextResponse.json({
    error: "Gateway descontinuado. Gere um PIX em POST /api/payments/create-pix.",
  }, { status: 410 });
}
