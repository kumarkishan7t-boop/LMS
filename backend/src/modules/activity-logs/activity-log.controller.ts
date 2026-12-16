import type { Request, Response } from "express";
import type { ActivityLogListQuery } from "./activity-log.schema";
import { activityLogService } from "./activity-log.service";

export async function listActivityLogs(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await activityLogService.listActivityLogs(
    req.validated?.query as ActivityLogListQuery,
  );
  res.json(result);
}
