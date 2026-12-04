import { Router } from "express";
import { adaptWebHandler } from "../lib/express-adapter";
import * as createPixHandler from "../handlers/payments/create-pix/handler";
import * as createPrefHandler from "../handlers/payments/create-preference/handler";
import * as invoicesHandler from "../handlers/payments/invoices/handler";
import * as statusHandler from "../handlers/payments/status/[id]/handler";
import * as webhookHandler from "../handlers/payments/webhook/handler";

export const paymentsRouter = Router();

paymentsRouter.post("/create-pix", adaptWebHandler(createPixHandler.POST));
paymentsRouter.post("/create-preference", adaptWebHandler(createPrefHandler.POST));
paymentsRouter.get("/invoices", adaptWebHandler(invoicesHandler.GET));
paymentsRouter.get("/status/:id", adaptWebHandler(statusHandler.GET));
paymentsRouter.post("/webhook", adaptWebHandler(webhookHandler.POST));

