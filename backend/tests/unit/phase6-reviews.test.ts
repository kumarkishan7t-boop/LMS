import { SampleStatus, SampleTestStatus } from "@prisma/client";
import {
  deriveSampleStatusFromTests,
} from "../../src/modules/results/result.rules";
import { reviewSubmitSchema } from "../../src/modules/reviews/review.schema";

const supersededAt = new Date("2026-12-01T00:00:00.000Z");

describe("deriveSampleStatusFromTests", () => {
  it("ignores tests that have been superseded by a retest", () => {
    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.REJECTED, supersededAt },
        { status: SampleTestStatus.ASSIGNED, supersededAt: null },
      ]),
    ).toBe(SampleStatus.TESTS_ASSIGNED);

    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.REJECTED, supersededAt },
        { status: SampleTestStatus.SUBMITTED, supersededAt: null },
      ]),
    ).toBe(SampleStatus.UNDER_REVIEW);

    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.REJECTED, supersededAt },
        { status: SampleTestStatus.APPROVED, supersededAt: null },
      ]),
    ).toBe(SampleStatus.APPROVED);

    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.REJECTED, supersededAt },
        { status: SampleTestStatus.DRAFT, supersededAt: null },
      ]),
    ).toBe(SampleStatus.IN_TESTING);

    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.REJECTED, supersededAt },
        { status: SampleTestStatus.CORRECTION_REQUESTED, supersededAt: null },
      ]),
    ).toBe(SampleStatus.IN_TESTING);
  });

  it("counts active rejected tests when deriving the status", () => {
    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.REJECTED, supersededAt: null },
      ]),
    ).toBe(SampleStatus.TESTS_ASSIGNED);

    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.REJECTED, supersededAt: null },
        { status: SampleTestStatus.ASSIGNED, supersededAt: null },
      ]),
    ).toBe(SampleStatus.TESTS_ASSIGNED);

    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.REJECTED, supersededAt: null },
        { status: SampleTestStatus.APPROVED, supersededAt: null },
      ]),
    ).toBe(SampleStatus.IN_TESTING);

    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.APPROVED, supersededAt: null },
        { status: SampleTestStatus.SUBMITTED, supersededAt: null },
      ]),
    ).toBe(SampleStatus.UNDER_REVIEW);
  });

  it("falls back to REGISTERED when every row is superseded", () => {
    expect(
      deriveSampleStatusFromTests([
        { status: SampleTestStatus.REJECTED, supersededAt },
      ]),
    ).toBe(SampleStatus.REGISTERED);
    expect(deriveSampleStatusFromTests([])).toBe(SampleStatus.REGISTERED);
  });
});

describe("reviewSubmitSchema", () => {
  it("requires a comment for REJECTED and CORRECTION_REQUESTED", () => {
    for (const decision of ["REJECTED", "CORRECTION_REQUESTED"] as const) {
      const missing = reviewSubmitSchema.safeParse({ version: 3, decision });
      expect(missing.success).toBe(false);
      if (!missing.success) {
        expect(missing.error.issues[0]).toMatchObject({
          path: ["comment"],
        });
        expect(missing.error.issues[0]?.message).toContain("comment is required");
      }

      expect(
        reviewSubmitSchema.safeParse({ version: 3, decision, comment: "" })
          .success,
      ).toBe(false);
      expect(
        reviewSubmitSchema.safeParse({
          version: 3,
          decision,
          comment: "   ",
        }).success,
      ).toBe(false);
      expect(
        reviewSubmitSchema.safeParse({
          version: 3,
          decision,
          comment: null,
        }).success,
      ).toBe(false);
      expect(
        reviewSubmitSchema.safeParse({
          version: 3,
          decision,
          comment: "Needs another run",
        }).success,
      ).toBe(true);
    }
  });

  it("makes the comment optional for APPROVED and trims it", () => {
    expect(
      reviewSubmitSchema.safeParse({ version: 3, decision: "APPROVED" }).success,
    ).toBe(true);
    expect(
      reviewSubmitSchema.safeParse({
        version: 3,
        decision: "APPROVED",
        comment: null,
      }).success,
    ).toBe(true);
    const parsed = reviewSubmitSchema.parse({
      version: 3,
      decision: "APPROVED",
      comment: "  Verified against method limits.  ",
    });
    expect(parsed.comment).toBe("Verified against method limits.");
  });

  it("rejects unknown fields, bad decisions and oversized comments", () => {
    expect(
      reviewSubmitSchema.safeParse({
        version: 3,
        decision: "APPROVED",
        status: "APPROVED",
      }).success,
    ).toBe(false);
    expect(
      reviewSubmitSchema.safeParse({ version: 3, decision: "APPROVE" }).success,
    ).toBe(false);
    expect(
      reviewSubmitSchema.safeParse({ decision: "APPROVED" }).success,
    ).toBe(false);
    expect(
      reviewSubmitSchema.safeParse({ version: 0, decision: "APPROVED" }).success,
    ).toBe(false);
    expect(
      reviewSubmitSchema.safeParse({
        version: 3,
        decision: "APPROVED",
        comment: "x".repeat(2001),
      }).success,
    ).toBe(false);
  });
});
