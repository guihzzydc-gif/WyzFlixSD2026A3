import { AppResponse as NextResponse } from "@/server/lib/http-response";
import fs from "fs";
import path from "path";

export async function GET() {
  try {
    const zipPath = path.join(
      process.cwd(),
      "public",
      "downloads",
      "wyzflix-discord-rpc.zip",
    );

    if (!fs.existsSync(zipPath)) {
      return NextResponse.json(
        { error: "Arquivo de extensão não encontrado." },
        { status: 404 },
      );
    }

    const fileBuffer = fs.readFileSync(zipPath);

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="wyzflix-discord-rpc.zip"',
        "Content-Length": String(fileBuffer.length),
        "Cache-Control": "no-cache",
      },
    });
  } catch (error: any) {
    console.error("[Download Extension API] Erro:", error?.message);
    return NextResponse.json(
      { error: "Erro interno ao baixar extensão." },
      { status: 500 },
    );
  }
}
