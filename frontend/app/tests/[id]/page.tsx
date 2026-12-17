"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ClipboardCheck, FileEdit } from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { AttachmentsPanel } from "@/components/attachments-panel";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  errorMessage,
  formatDateTime,
  formatLabel,
  statusVariant,
} from "@/lib/format";
import type { TestDetail } from "@/lib/types";

export default function TestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [detail, setDetail] = useState<TestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
          <Link href="/tests" className={buttonVariants({ variant: "outline" })}>
            Back to tests
          </Link>
        </div>
      </AppShell>
    );
  }

  const isAssignedAnalyst =
    user?.role === "ANALYST" && detail.analyst.id === user.id;
  const canEnterResult =
    isAssignedAnalyst &&
    ["ASSIGNED", "DRAFT", "CORRECTION_REQUESTED"].includes(detail.status);
  const canReview = user?.role === "REVIEWER" && detail.status === "SUBMITTED";

  return (
    <AppShell>
      <PageHeader
        title={`${detail.snapshotCode} — ${detail.snapshotName}`}
        description={`Assigned ${formatDateTime(detail.assignedAt)} by ${detail.assignedBy.fullName}`}
        actions={
          <>
            <Link
              href="/tests"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Link>
            {canEnterResult ? (
              <Link
                href={`/tests/${detail.id}/results`}
                className={buttonVariants({ size: "sm" })}
              >
                <FileEdit className="h-4 w-4" />
                {detail.status === "DRAFT" ? "Continue result" : "Enter result"}
              </Link>
            ) : null}
            {canReview ? (
              <Link
                href={`/tests/${detail.id}/review`}
                className={buttonVariants({ size: "sm" })}
              >
                <ClipboardCheck className="h-4 w-4" />
                Review result
              </Link>
            ) : null}
          </>
        }
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Test information</CardTitle>
              <CardDescription>
                Snapshot captured when the test was assigned
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Badge variant={statusVariant(detail.status)}>
                {formatLabel(detail.status)}
              </Badge>
              {detail.supersededAt ? (
                <Badge variant="muted">Superseded</Badge>
              ) : null}
            </div>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <Info label="Test code" value={detail.snapshotCode} mono />
              <Info label="Method" value={detail.snapshotMethod ?? "—"} />
              <Info label="Analyst" value={detail.analyst.fullName} />
              <Info label="Assigned by" value={detail.assignedBy.fullName} />
              <Info label="Version" value={String(detail.version)} />
              <Info
                label="Submitted at"
                value={formatDateTime(detail.submittedAt)}
              />
              <Info label="Decided at" value={formatDateTime(detail.decidedAt)} />
              <Info
                label="Retest of"
                value={detail.supersedesId ? `Test #${detail.supersedesId}` : "—"}
              />
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  Sample
                </dt>
                <dd className="mt-1">
                  <Link
                    href={`/samples/${detail.sample.code}`}
                    className="text-primary hover:underline"
                  >
                    {detail.sample.code} — {detail.sample.name}
                  </Link>
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Parameters ({detail.parameterSnapshot.length})</CardTitle>
            <CardDescription>Frozen parameter specification</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {detail.parameterSnapshot.map((param) => (
              <div
                key={param.name}
                className="rounded-md border border-border p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{param.name}</span>
                  <Badge variant="muted">{param.dataType}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {param.dataType === "NUMERIC"
                    ? `Range ${param.minValue ?? "?"} – ${param.maxValue ?? "?"}${param.unit ? ` ${param.unit}` : ""}`
                    : param.dataType === "QUALITATIVE"
                      ? `Options: ${(param.options ?? []).join(", ")}`
                      : "Text value"}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Result</CardTitle>
          <CardDescription>
            {detail.result
              ? `Version ${detail.result.version} · entered by ${detail.result.enteredBy.fullName}`
              : "No result has been saved yet"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!detail.result ? (
            <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No result saved.
            </p>
          ) : (
            <div className="space-y-4">
              {detail.result.observations ? (
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    Observations
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">
                    {detail.result.observations}
                  </p>
                </div>
              ) : null}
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
                          : value.valueText || "—"}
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
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Revision history ({detail.revisions.length})</CardTitle>
          <CardDescription>
            Immutable snapshots created each time a result is submitted
          </CardDescription>
        </CardHeader>
        <CardContent>
          {detail.revisions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No revisions yet.</p>
          ) : (
            <div className="space-y-3">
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
                      Submitted by {revision.submittedBy.fullName} on{" "}
                      {formatDateTime(revision.submittedAt)}
                    </span>
                  </div>
                  {revision.reviewer ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Reviewed by {revision.reviewer.fullName} on{" "}
                      {formatDateTime(revision.decidedAt)}
                    </p>
                  ) : null}
                  {revision.comment ? (
                    <p className="mt-2 rounded-md bg-muted/50 p-2 text-sm">
                      {revision.comment}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-4">
        <AttachmentsPanel testId={detail.id} />
      </div>
    </AppShell>
  );
}

function Info({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className={mono ? "mt-1 font-mono text-xs" : "mt-1"}>{value}</dd>
    </div>
  );
}
