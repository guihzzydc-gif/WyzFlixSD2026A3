import { createExpressApp } from "./app";

const port = Number(process.env["EXPRESS_PORT"] || process.env["PORT"] || 4000);
const host = process.env["HOST"] || "127.0.0.1";

const app = createExpressApp();

app.listen(port, host, () => {
  console.log(`[WyzFlix Express API] Servidor REST rodando em http://${host}:${port}`);
});
