import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error: "Pagamentos automatizados via PIX estão desativados. Para adquirir planos do WyzFlix, acesse nosso Discord oficial: https://discord.gg/wyz",
      discordInvite: "https://discord.gg/wyz",
    },
    { status: 403 }
  );
}
    } catch (err: any) {
      console.error("[PurinCash PIX Error]", err);
      return NextResponse.json(
        { error: "Não foi possível gerar o PIX agora. Tente novamente em instantes." },
        { status: 400 }
      );
    }

    if (!charge || !charge.paymentId) {
      console.error("[PurinCash PIX Error] Resposta sem paymentId", charge);
      return NextResponse.json({ error: "Não foi possível gerar o PIX agora. Tente novamente em instantes." }, { status: 400 });
    }

    const qrCode = charge.pix?.brCode || "";
    const qrBuffer = decodeQrImage(charge.pix?.qrCodeImage);
    const qrCodeBase64 = qrBuffer ? qrBuffer.toString("base64") : "";
    const ticketUrl = charge.pix?.ticketUrl || null;

    // Salvar registro de pagamento pendente no MongoDB
    await db.collection("payments").insertOne({
      paymentId: String(charge.paymentId),
      userId: new ObjectId(session.id),
      userEmail: payerEmail,
      planId: plan.id,
      planName: plan.name,
      amount: plan.price,
      amountCents: valueCents,
      status: charge.status || "pending",
      paymentMethod: "pix",
      qrCode,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return NextResponse.json({
      success: true,
      paymentId: String(charge.paymentId),
      status: charge.status,
      qrCode,
      qrCodeBase64,
      ticketUrl,
      plan: {
        id: plan.id,
        name: plan.name,
        price: plan.price,
        priceFormatted: plan.priceFormatted,
      },
    });
  } catch (error: any) {
    console.error("[Create PIX error]:", error);
    return NextResponse.json({ error: "Erro interno ao processar PIX" }, { status: 500 });
  }
}
