"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/input";
import { PageLoader } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { errorMessage, formatLabel, statusVariant } from "@/lib/format";
import type { TestDetail } from "@/lib/types";

type ReviewDecision = "APPROVED" | "REJECTED" | "CORRECTION_REQUESTED";

export default function TestReviewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [detail, setDetail] = useState<TestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [decision, setDecision] = useState<ReviewDecision | "">("");
  const [comment, setComment] = useState("");

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<{ data: TestDetail }>(
        `/api/sample-tests/${id}`,
      );
      setDetail(response.data);
    } catch (err) {
      setError(errorMessage(err, "Failed to load test"));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !decision) return;
    setError(null);
    if (
      (decision === "REJECTED" || decision === "CORRECTION_REQUESTED") &&
      !comment.trim()
    ) {
      setError("A comment is required when rejecting or requesting correction.");
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest(`/api/sample-tests/${detail.id}/review`, {
        method: "POST",
        body: JSON.stringify({
          version: detail.version,
          decision,
          comment: comment.trim() || null,
        }),
      });
      router.push(`/tests/${detail.id}`);
    } catch (err) {
      setError(errorMessage(err, "Failed to submit review"));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <PageLoader label="Loading test…" />
      </AppShell>
    );
  }

  if (!detail) {
    return (
      <AppShell>
        <Alert variant="destructive">{error ?? "Test not found."}</Alert>
        <div className="mt-4">
          <Link
            href={`/tests/${id}`}
            className={buttonVariants({ variant: "outline" })}
          >
            Back to test
          </Link>
        </div>
      </AppShell>
    );
  }

  const latest = detail.revisions[detail.revisions.length - 1] ?? null;
  const canReview = user?.role === "REVIEWER" && detail.status === "SUBMITTED";

  return (
    <AppShell>
      <PageHeader
        title={`Review — ${detail.snapshotCode}`}
        description={`${detail.snapshotName} · ${detail.sample.code} — ${detail.sample.name}`}
        actions={
          <>
            <Link
              href={`/tests/${detail.id}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft className="h-4 w-4" />
              Back to test
            </Link>
            <Badge variant={statusVariant(detail.status)}>
              {formatLabel(detail.status)}
            </Badge>
          </>
        }
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Submitted result</CardTitle>
            <CardDescription>
              {detail.result
                ? `Entered by ${detail.result.enteredBy.fullName}`
                : "No result"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {detail.result?.observations ? (
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  Observations
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm">
                  {detail.result.observations}
                </p>
              </div>
            ) : null}
            {detail.result ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Parameter</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead>Reference range</TableHead>
                    <TableHead>Flag</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.result.values.map((value) => (
                    <TableRow key={value.id}>
                      <TableCell className="font-medium">
                        {value.parameterName}
                      </TableCell>
                      <TableCell>
                        {value.dataType === "NUMERIC"
                          ? `${value.valueNumeric ?? "—"}${value.unit ? ` ${value.unit}` : ""}`
                          : value.dataType === "QUALITATIVE" ? (
                            <Badge variant="info">{value.valueText || "—"}</Badge>
                          ) : (
                            value.valueText || "—"
                          )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {value.dataType === "NUMERIC"
                          ? `${value.minValue ?? "—"} – ${value.maxValue ?? "—"}`
                          : value.dataType === "QUALITATIVE"
                            ? "Qualitative"
                            : "—"}
                      </TableCell>
                      <TableCell>
                        {value.dataType === "QUALITATIVE" ? (
                          <span className="text-muted-foreground">—</span>
                        ) : value.isOutOfSpec ? (
                          <Badge variant="destructive">Out of spec</Badge>
                        ) : (
                          <Badge variant="success">In spec</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Review decision</CardTitle>
            <CardDescription>
              {canReview
                ? "Approve, reject or request a correction."
                : "This test is not awaiting your review."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!canReview ? (
              <Alert variant="info">
                {user?.role !== "REVIEWER"
                  ? "Only reviewers can decide on submitted results."
                  : `This test is ${formatLabel(detail.status)}; only submitted tests can be reviewed.`}
              </Alert>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="decision">Decision</Label>
                  <Select
                    id="decision"
                    value={decision}
                    onChange={(e) =>
                      setDecision(e.target.value as ReviewDecision | "")
                    }
                  >
                    <option value="">Select decision…</option>
                    <option value="APPROVED">Approve</option>
                    <option value="CORRECTION_REQUESTED">
                      Request correction
                    </option>
                    <option value="REJECTED">Reject</option>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="comment">
                    Comment{" "}
                    {decision === "REJECTED" ||
                    decision === "CORRECTION_REQUESTED" ? (
                      <span className="text-red-400">*</span>
                    ) : null}
                  </Label>
                  <Textarea
                    id="comment"
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Reason or instructions for the analyst…"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {decision === "APPROVED" ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : decision === "REJECTED" ? (
                    <XCircle className="h-4 w-4" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  {submitting ? "Submitting…" : "Submit decision"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {detail.revisions.length > 0 ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Revision history ({detail.revisions.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {detail.revisions.map((revision) => (
              <div
                key={revision.id}
                className="rounded-lg border border-border p-4 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    Revision {revision.revisionNumber}
                  </span>
                  {revision.decision ? (
                    <Badge variant={statusVariant(revision.decision)}>
                      {formatLabel(revision.decision)}
                    </Badge>
                  ) : (
                    <Badge variant="info">Pending review</Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    Submitted by {revision.submittedBy.fullName}
                  </span>
                </div>
                {revision.comment ? (
                  <p className="mt-2 rounded-md bg-muted/50 p-2">
                    {revision.comment}
                  </p>
                ) : null}
                {latest && latest.id === revision.id && latest.comment ? null : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </AppShell>
  );
}
