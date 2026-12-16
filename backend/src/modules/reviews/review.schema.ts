import { z } from "zod";
import { reviewDecisionSchema } from "../results/result.schema";

export const reviewSubmitSchema = z
  .strictObject({
    version: z.number().int().positive(),
    decision: reviewDecisionSchema,
    comment: z.string().trim().max(2000).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (
      (value.decision === "REJECTED" ||
        value.decision === "CORRECTION_REQUESTED") &&
      !value.comment
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["comment"],
        message:
          "A comment is required when rejecting or requesting correction",
      });
    }
  });

export type ReviewSubmitInput = z.infer<typeof reviewSubmitSchema>;
