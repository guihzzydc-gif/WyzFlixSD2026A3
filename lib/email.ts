import nodemailer, { type Transporter } from "nodemailer";

interface SendVerificationEmailParams {
  to: string;
  code: string;
  userName?: string;
}

let cachedTransporter: Transporter | null = null;

function getTransporter() {
  const smtpHost = process.env["SMTP_HOST"];
  const smtpPort = Number(process.env["SMTP_PORT"] || 587);
  const smtpUser = process.env["SMTP_USER"];
  const smtpPass = process.env["SMTP_PASS"];

  if (!smtpHost || !smtpUser || !smtpPass) {
    return null;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      requireTLS: smtpPort !== 465,
      pool: true,
      maxConnections: 3,
      maxMessages: 100,
      dnsTimeout: 10000,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
      tls: {
        rejectUnauthorized: true,
      },
    });
  }

  return cachedTransporter;
}

export async function sendPasswordResetEmail({ to, code, userName }: SendVerificationEmailParams): Promise<{ success: boolean; error?: string }> {
  const smtpUser = process.env["SMTP_USER"];
  const smtpFrom = process.env["SMTP_FROM"] || `"WyzFlix" <${smtpUser || "noreply@wyzflix.com"}>`;

  const transporter = getTransporter();

  if (!transporter) {
    console.info("[WyzFlix Email] SMTP is not configured; delivery unavailable.");
    return { success: false, error: "SMTP is not configured" };
  }

  try {
    const htmlContent = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>Recuperação de Senha - WyzFlix</title>
      <style>
        body { font-family: 'Segoe UI', Helvetica, Arial, sans-serif; background-color: #0b0b0e; color: #ffffff; margin: 0; padding: 20px; }
        .container { max-width: 520px; margin: 0 auto; background: #141418; border: 1px solid rgba(255,255,255,0.1); border-radius: 20px; overflow: hidden; box-shadow: 0 10px 40px rgba(0,0,0,0.8); }
        .header { background: linear-gradient(135deg, #1b050e 0%, #2a0916 50%, #0d0d0f 100%); padding: 30px 20px; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.08); }
        .logo-title { font-size: 28px; font-weight: 900; letter-spacing: 2px; color: #ffffff; text-transform: uppercase; margin: 0; }
        .logo-accent { color: #b41844; }
        .content { padding: 30px 25px; text-align: center; }
        .title { font-size: 20px; font-weight: 700; color: #ffffff; margin-bottom: 10px; }
        .description { font-size: 14px; color: #a1a1aa; line-height: 1.6; margin-bottom: 25px; }
        .code-box { background: #1f1f26; border: 2px dashed #b41844; border-radius: 14px; padding: 18px 20px; font-size: 32px; font-weight: 900; letter-spacing: 8px; color: #ffffff; text-align: center; margin: 0 auto 25px; max-width: 280px; }
        .warning { font-size: 12px; color: #71717a; line-height: 1.5; margin-top: 20px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 20px; }
        .footer { background: #0e0e12; padding: 15px 20px; text-align: center; font-size: 11px; color: #52525b; border-top: 1px solid rgba(255,255,255,0.05); }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1 class="logo-title">WYZ<span class="logo-accent">FLIX</span></h1>
        </div>
        <div class="content">
          <h2 class="title">Recuperação de Senha</h2>
          <p class="description">
            Olá, <strong>${escapeHtml(userName || "usuário")}</strong>!<br>
            Recebemos uma solicitação para redefinir a senha da sua conta WyzFlix associada ao e-mail <strong>${escapeHtml(to)}</strong>.
          </p>
          <p style="font-size: 13px; color: #d4d4d8; margin-bottom: 10px; font-weight: 600;">Seu código de verificação é:</p>
          <div class="code-box">${escapeHtml(code)}</div>
          <p style="font-size: 13px; color: #e4e4e7; margin-bottom: 5px;">
            Insira este código na tela de redefinição para cadastrar sua nova senha.
          </p>
          <p class="warning">
            ⏱️ Este código expira em <strong>15 minutos</strong>.<br>
            Se você não solicitou a redefinição de senha, ignore este e-mail. Sua conta continua segura.
          </p>
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} WyzFlix. Todos os direitos reservados.
        </div>
      </div>
    </body>
    </html>
    `;

    await transporter.sendMail({
      from: smtpFrom,
      to,
      subject: `${code} é o seu código de recuperação WyzFlix`,
      text: `Seu código de recuperação WyzFlix é: ${code}. Válido por 15 minutos.`,
      html: htmlContent,
    });

    console.log(`[WyzFlix Email] ✅ E-mail de recuperação enviado com sucesso para ${to}`);
    return { success: true };
  } catch (err: any) {
    console.error(`[WyzFlix Email] ❌ Erro ao enviar e-mail via SMTP para ${to}:`, err.message);
    return { success: false, error: "Email delivery failed" };
  }
}

export async function sendSignupEmail({ to, code, userName }: SendVerificationEmailParams): Promise<{ success: boolean; error?: string }> {
  const transporter = getTransporter();
  if (!transporter) return { success: false, error: "SMTP is not configured" };
  const content = renderSignupEmail({ to, code, userName });
  try {
    await transporter.sendMail({
      from: process.env["SMTP_FROM"] || `"WyzFlix" <${process.env["SMTP_USER"]}>`,
      to,
      subject: "Confirme seu e-mail • WyzFlix",
      text: `Olá, ${userName || "visitante"}! Seu código WyzFlix é ${code}. Válido por 15 minutos. Se você não iniciou este cadastro, ignore esta mensagem.`,
      html: content,
    });
    return { success: true };
  } catch {
    console.error("[WyzFlix Email] Signup email delivery failed.");
    return { success: false, error: "Email delivery failed" };
  }
}

export function renderSignupEmail({ to, code, userName }: SendVerificationEmailParams): string {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirme seu e-mail | WyzFlix</title></head>
  <body style="margin:0;padding:0;background:#08080c;font-family:Arial,Helvetica,sans-serif;color:#f5f5f7">
  <div style="display:none;max-height:0;overflow:hidden">Seu próximo filme começa aqui. Confirme seu e-mail para criar sua conta WyzFlix.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#08080c"><tr><td align="center" style="padding:40px 16px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#121218;border:1px solid #2b2330;border-radius:24px;overflow:hidden">
  <tr><td style="padding:36px 32px;background:#200d18;border-bottom:1px solid #40202e">
  <p style="margin:0;font-size:29px;letter-spacing:5px;font-weight:900;color:#ffffff">WYZ<span style="color:#ef3468">FLIX</span></p>
  <p style="margin:12px 0 0;color:#e790ab;font-size:10px;letter-spacing:3px;font-weight:bold">SEU UNIVERSO DE ENTRETENIMENTO</p></td></tr>
  <tr><td style="padding:36px 32px">
  <p style="margin:0 0 18px;color:#ef638b;font-size:11px;letter-spacing:2px;font-weight:bold">FALTA SÓ UM PASSO</p>
  <h1 style="margin:0 0 20px;font-size:30px;line-height:1.2;color:#ffffff">Prepare a pipoca.<br>O seu lugar está aqui.</h1>
  <p style="margin:0 0 12px;font-size:15px;line-height:1.7;color:#c8c4ce">Olá, <strong style="color:#ffffff">${escapeHtml(userName || "visitante")}</strong>! Confirme seu e-mail para concluir seu cadastro e entrar no WyzFlix.</p>
  <p style="margin:0 0 24px;font-size:13px;line-height:1.6;color:#a9a1b0;word-break:break-word">Cadastro solicitado para ${escapeHtml(to)}</p>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px;background:#210e19;border:1px solid #81304c;border-radius:16px">
  <p style="margin:0 0 14px;font-size:10px;letter-spacing:2px;color:#e8a2b7;font-weight:bold">SEU CÓDIGO DE CONFIRMAÇÃO</p>
  <p style="margin:0;font-family:monospace;font-size:38px;font-weight:bold;letter-spacing:8px;color:#ffffff">${escapeHtml(code)}</p>
  <p style="margin:14px 0 0;font-size:12px;color:#c7a6b4">Válido por 15 minutos</p></td></tr></table>
  <p style="margin:24px 0 0;font-size:13px;line-height:1.7;color:#b0a9b8">Volte à tela de cadastro e digite os seis números acima. Não compartilhe este código com ninguém.</p>
  <p style="margin:24px 0 0;padding-top:22px;border-top:1px solid #2c2732;font-size:12px;line-height:1.7;color:#8f8799">Não foi você? Ignore esta mensagem. Nenhuma conta será criada sem a confirmação do código.</p>
  </td></tr><tr><td align="center" style="padding:22px;background:#0d0d12;color:#82798c;font-size:11px;line-height:1.7">© ${new Date().getFullYear()} WyzFlix<br>Uma nova história espera por você.</td></tr>
  </table></td></tr></table></body></html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char] || char));
}
