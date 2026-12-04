import { AppResponse as NextResponse } from "@/server/lib/http-response";

export async function POST() {
  return NextResponse.json(
    {
      error: "Pagamentos automatizados via PIX estão desativados. Para adquirir planos do WyzFlix, acesse nosso Discord oficial: https://discord.gg/wyz",
      discordInvite: "https://discord.gg/wyz",
    },
    { status: 403 }
  );
}
