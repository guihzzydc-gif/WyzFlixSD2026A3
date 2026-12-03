import { Router } from "express";
import { listUserDevices, revokeDevice } from "../../lib/devices";
import { requireAuth } from "../middleware/auth";

export const devicesRouter = Router();
devicesRouter.use(requireAuth);

devicesRouter.get("/", async (req, res) => {
  try {
    const devices = await listUserDevices(req.auth!.userId);
    return res.json({ success: true, data: devices });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao listar dispositivos" });
  }
});

devicesRouter.delete("/:deviceId", async (req, res) => {
  const { deviceId } = req.params;
  if (!deviceId) {
    return res.status(400).json({ success: false, error: "deviceId é obrigatório" });
  }

  try {
    await revokeDevice(req.auth!.userId, deviceId);
    return res.json({ success: true, message: "Dispositivo revogado com sucesso" });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao revogar dispositivo" });
  }
});
