import type { Request, Response } from "express";
import { UnauthenticatedError } from "../../common/errors";
import type { ReviewSubmitInput } from "./review.schema";
import { reviewService } from "./review.service";

export async function reviewTest(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }
  const testId = (req.validated?.params as { id: number }).id;
  const test = await reviewService.reviewTest(
    testId,
    req.validated?.body as ReviewSubmitInput,
    req.auth.id,
  );
  res.json({ data: test });
}
