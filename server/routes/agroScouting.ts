import { Router, Response } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AuthenticatedRequest } from "../middleware/auth.js";
import {
  createScouting,
  listScouts,
  pestPressureMap,
  listMonitoringPoints,
  createMonitoringPoint,
  toggleMonitoringPoint,
} from "../services/agroScouting";

type ResolveOrg = (
  req: AuthenticatedRequest,
  res: Response
) => Promise<{ id: string } | null>;

export function createAgroScoutingRouter(
  supabase: SupabaseClient,
  resolveOrg: ResolveOrg
): Router {
  const router = Router();

  router.get("/scouts", async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const fieldId = typeof req.query.field_id === "string" ? req.query.field_id : undefined;
      const type = typeof req.query.type === "string" ? (req.query.type as any) : undefined;
      const from = typeof req.query.from === "string" ? req.query.from : undefined;
      const to = typeof req.query.to === "string" ? req.query.to : undefined;
      const limitStr = typeof req.query.limit === "string" ? parseInt(req.query.limit, 10) : undefined;

      const scouts = await listScouts(supabase, org.id, {
        fieldId,
        type,
        from,
        to,
        limit: limitStr,
      });

      return res.json({ success: true, data: scouts });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  router.post("/scouts", async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const newScout = await createScouting(supabase, org.id, req.body);
      return res.status(201).json({ success: true, data: newScout });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  router.get("/scouts/pressure", async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const fieldId = typeof req.query.field_id === "string" ? req.query.field_id : undefined;

      const pressure = await pestPressureMap(supabase, org.id, fieldId);
      return res.json({ success: true, data: pressure });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  router.get("/monitoring-points", async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const fieldId = typeof req.query.field_id === "string" ? req.query.field_id : undefined;

      const points = await listMonitoringPoints(supabase, org.id, fieldId);
      return res.json({ success: true, data: points });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  router.post("/monitoring-points", async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const newPoint = await createMonitoringPoint(supabase, org.id, req.body);
      return res.status(201).json({ success: true, data: newPoint });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  router.patch("/monitoring-points/:id", async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const pointId = String(req.params.id);
      const { active } = req.body;

      if (typeof active !== "boolean") {
        throw new Error("El campo 'active' debe ser booleano");
      }

      const updated = await toggleMonitoringPoint(supabase, org.id, pointId, active);
      return res.json({ success: true, data: updated });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  return router;
}
