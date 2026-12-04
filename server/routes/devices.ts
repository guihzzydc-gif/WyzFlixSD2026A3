import { Router } from "express";
import { listUserDevices, revokeDevice } from "../../lib/devices";
import { requireAuth } from "../middleware/auth";

// Rotas de dispositivos conectados na coleção "devices" (protegidas por JWT)
export const devicesRouter = Router();
devicesRouter.use(requireAuth);

// GET /api/devices -> Lista os aparelhos conectados do usuário autenticado
devicesRouter.get("/", async (req, res) => {
  try {
    // listUserDevices consulta a coleção "devices" no MongoDB filtrando por userId
    const devices = await listUserDevices(req.auth!.userId);
    return res.json({ success: true, data: devices });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao listar dispositivos" });
  }
});

// DELETE /api/devices/:deviceId -> Revoga o acesso de um dispositivo específico
devicesRouter.delete("/:deviceId", async (req, res) => {
  const { deviceId } = req.params;
  if (!deviceId) {
    return res.status(400).json({ success: false, error: "deviceId é obrigatório" });
  }

  try {
    // revokeDevice marca revokedAt na coleção "devices" para bloquear o token desse aparelho
    await revokeDevice(req.auth!.userId, deviceId);
    return res.json({ success: true, message: "Dispositivo revogado com sucesso" });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao revogar dispositivo" });
  }
});

