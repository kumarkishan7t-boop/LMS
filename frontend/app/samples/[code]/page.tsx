"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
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
import { Label, Select } from "@/components/ui/input";
import { PageLoader } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  errorMessage,
  formatDate,
  formatDateTime,
  formatLabel,
  priorityVariant,
  statusVariant,
} from "@/lib/format";
import type {
  Paginated,
  SampleDetail,
  TestDefinition,
  UserAccount,
} from "@/lib/types";

type AssignmentRow = { testDefinitionId: string; analystId: string };

export default function SampleDetailPage() {
  const { code } = useParams<{ code: string }>();
  const { user } = useAuth();
  const [detail, setDetail] = useState<SampleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [definitions, setDefinitions] = useState<TestDefinition[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([
    { testDefinitionId: "", analystId: "" },
  ]);
  const [assigning, setAssigning] = useState(false);

  const [staffUsers, setStaffUsers] = useState<UserAccount[]>([]);
  const [reviewerUsers, setReviewerUsers] = useState<UserAccount[]>([]);
  const [analystUsers, setAnalystUsers] = useState<UserAccount[]>([]);
  const [staffId, setStaffId] = useState("");
  const [reviewerId, setReviewerId] = useState("");
  const [savingAssignment, setSavingAssignment] = useState(false);

  const load = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<{ data: SampleDetail }>(
        `/api/samples/by-code/${encodeURIComponent(code)}`,
      );
      setDetail(response.data);
      setStaffId(response.data.staff ? String(response.data.staff.id) : "");
      setReviewerId(
        response.data.reviewer ? String(response.data.reviewer.id) : "",
      );
    } catch (err) {
      setError(errorMessage(err, "Failed to load sample"));
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  useEffect(() => {
    if (!user || !detail) return;
    if (user.role !== "ADMIN") return;
    apiRequest<Paginated<TestDefinition>>(
      "/api/test-definitions?page=1&pageSize=100&isActive=true",
    )
      .then((res) => setDefinitions(res.data))
      .catch(() => undefined);
    const loadRole = (
      role: "LAB_STAFF" | "REVIEWER" | "ANALYST",
      setter: (users: UserAccount[]) => void,
    ) => {
      apiRequest<Paginated<UserAccount>>(
        `/api/users?role=${role}&isActive=true&page=1&pageSize=100`,
      )
        .then((res) => setter(res.data))
        .catch(() => undefined);
    };
    loadRole("LAB_STAFF", setStaffUsers);
    loadRole("REVIEWER", setReviewerUsers);
    loadRole("ANALYST", setAnalystUsers);
  }, [user, detail]);

  async function handleSaveAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    setNotice(null);
    setSavingAssignment(true);
    try {
      const response = await apiRequest<{ data: SampleDetail }>(
        `/api/samples/${detail.id}/assignment`,
        {
          method: "PATCH",
          body: JSON.stringify({
            version: detail.version,
            staffId: staffId ? Number(staffId) : null,
            reviewerId: reviewerId ? Number(reviewerId) : null,
          }),
        },
      );
      setDetail(response.data);
      setStaffId(response.data.staff ? String(response.data.staff.id) : "");
      setReviewerId(
        response.data.reviewer ? String(response.data.reviewer.id) : "",
      );
      setNotice("Sample assignment saved.");
    } catch (err) {
      setError(errorMessage(err, "Failed to update assignment"));
    } finally {
      setSavingAssignment(false);
    }
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    setNotice(null);
    const tests = assignments
      .filter((row) => row.testDefinitionId && row.analystId)
      .map((row) => ({
        testDefinitionId: Number(row.testDefinitionId),
        analystId: Number(row.analystId),
      }));
    if (tests.length === 0) {
      setError("Choose a test definition and analyst for at least one row.");
      return;
    }
    setAssigning(true);
    try {
      const response = await apiRequest<{ data: SampleDetail }>(
        `/api/samples/${detail.id}/tests`,
        {
          method: "POST",
          body: JSON.stringify({ version: detail.version, tests }),
        },
      );
      setDetail(response.data);
      setAssignments([{ testDefinitionId: "", analystId: "" }]);
      setNotice("Tests assigned successfully.");
    } catch (err) {
      setError(errorMessage(err, "Failed to assign tests"));
    } finally {
      setAssigning(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <PageLoader label="Loading sample…" />
      </AppShell>
    );
  }

  if (!detail) {
    return (
      <AppShell>
        <Alert variant="destructive">{error ?? "Sample not found."}</Alert>
        <div className="mt-4">
          <Link href="/samples" className={buttonVariants({ variant: "outline" })}>
            Back to samples
          </Link>
        </div>
      </AppShell>
    );
  }

  const canEdit = user?.role === "LAB_STAFF" && detail.status === "REGISTERED";
  const canAssign =
    user?.role === "ADMIN" &&
    ["REGISTERED", "TESTS_ASSIGNED", "IN_TESTING", "UNDER_REVIEW"].includes(
      detail.status,
    );
  const canManageAssignment =
    user?.role === "ADMIN" &&
    detail.status !== "APPROVED" &&
    detail.status !== "REPORT_GENERATED";

  return (
    <AppShell>
      <PageHeader
        title={`${detail.code} — ${detail.name}`}
        description={`Registered ${formatDateTime(detail.registeredAt)} by ${detail.createdBy.fullName}`}
        actions={
          <>
            <Link
              href="/samples"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Link>
            {canEdit ? (
              <Link
                href={`/samples/${detail.code}/edit`}
                className={buttonVariants({ size: "sm" })}
              >
                <Pencil className="h-4 w-4" />
                Edit sample
              </Link>
            ) : null}
          </>
        }
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}
      {notice ? <Alert variant="success" className="mb-4">{notice}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Sample information</CardTitle>
              <CardDescription>Intake and identification details</CardDescription>
            </div>
            <div className="flex gap-2">
              <Badge variant={statusVariant(detail.status)}>
                {formatLabel(detail.status)}
              </Badge>
              <Badge variant={priorityVariant(detail.priority)}>
                {detail.priority}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <Info label="Sample code" value={detail.code} mono />
              <Info label="Customer" value={detail.customer.name} />
              <Info label="Customer reference" value={detail.customerSampleRef ?? "—"} />
              <Info label="Sample type" value={detail.sampleType} />
              <Info
                label="Quantity"
                value={`${Number(detail.quantity)} ${detail.unit}`}
              />
              <Info label="Condition" value={detail.condition ?? "—"} />
              <Info label="Collection date" value={formatDate(detail.collectionDate)} />
              <Info label="Received date" value={formatDate(detail.receivedDate)} />
              <Info label="Version" value={String(detail.version)} />
              <Info label="Last updated" value={formatDateTime(detail.updatedAt)} />
              <Info
                label="Assigned lab staff"
                value={detail.staff?.fullName ?? "Unassigned"}
              />
              <Info
                label="Assigned reviewer"
                value={detail.reviewer?.fullName ?? "Unassigned"}
              />
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  Description
                </dt>
                <dd className="mt-1">{detail.description ?? "—"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  Remarks
                </dt>
                <dd className="mt-1">{detail.remarks ?? "—"}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Workflow</CardTitle>
            <CardDescription>Current stage and next steps</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Tests assigned</span>
              <span className="font-semibold">{detail.tests.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Approved</span>
              <span className="font-semibold">
                {detail.tests.filter((t) => t.status === "APPROVED").length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Awaiting review</span>
              <span className="font-semibold">
                {detail.tests.filter((t) => t.status === "SUBMITTED").length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Rejected / correction</span>
              <span className="font-semibold">
                {
                  detail.tests.filter(
                    (t) =>
                      t.status === "REJECTED" ||
                      t.status === "CORRECTION_REQUESTED",
                  ).length
                }
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {canManageAssignment ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Assign sample</CardTitle>
            <CardDescription>
              Assign one lab staff member and one reviewer to this sample.
              Only ADMIN can change these assignments.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSaveAssignment}
              className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            >
              <div className="space-y-1">
                <Label>Lab staff</Label>
                <Select
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {staffUsers.map((staff) => (
                    <option key={staff.id} value={staff.id}>
                      {staff.fullName} — {staff.email}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Reviewer</Label>
                <Select
                  value={reviewerId}
                  onChange={(e) => setReviewerId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {reviewerUsers.map((reviewer) => (
                    <option key={reviewer.id} value={reviewer.id}>
                      {reviewer.fullName} — {reviewer.email}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="submit" size="sm" disabled={savingAssignment}>
                {savingAssignment ? "Saving…" : "Save assignment"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Assigned tests ({detail.tests.length})</CardTitle>
          <CardDescription>
            Each test captures its own parameter snapshot and result workflow.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {detail.tests.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No tests assigned yet.
            </p>
          ) : (
            detail.tests.map((test) => (
              <div
                key={test.id}
                className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {test.snapshotCode}
                    </span>
                    <span className="font-medium">{test.snapshotName}</span>
                    <Badge variant={statusVariant(test.status)}>
                      {formatLabel(test.status)}
                    </Badge>
                    {test.supersededAt ? (
                      <Badge variant="muted">Superseded</Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Analyst: {test.analyst.fullName} · Assigned{" "}
                    {formatDateTime(test.assignedAt)} · Version {test.version}
                    {test.supersedesId
                      ? ` · Retest of test #${test.supersedesId}`
                      : ""}
                  </p>
                </div>
                <Link
                  href={`/tests/${test.id}`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Open test
                </Link>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {canAssign ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Assign tests</CardTitle>
            <CardDescription>
              Pick one or more active test definitions and assign each to an
              analyst.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAssign} className="space-y-3">
              {assignments.map((row, index) => (
                <div
                  key={index}
                  className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_auto]"
                >
                  <div className="space-y-1">
                    <Label>Test definition</Label>
                    <Select
                      value={row.testDefinitionId}
                      onChange={(e) =>
                        setAssignments((rows) =>
                          rows.map((r, i) =>
                            i === index
                              ? { ...r, testDefinitionId: e.target.value }
                              : r,
                          ),
                        )
                      }
                    >
                      <option value="">Select test…</option>
                      {definitions.map((def) => (
                        <option key={def.id} value={def.id}>
                          {def.code} — {def.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Analyst</Label>
                    <Select
                      value={row.analystId}
                      onChange={(e) =>
                        setAssignments((rows) =>
                          rows.map((r, i) =>
                            i === index ? { ...r, analystId: e.target.value } : r,
                          ),
                        )
                      }
                    >
                      <option value="">Select analyst…</option>
                      {analystUsers.map((analyst) => (
                        <option key={analyst.id} value={analyst.id}>
                          {analyst.fullName} — {analyst.email}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex items-end">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove row"
                      disabled={assignments.length === 1}
                      onClick={() =>
                        setAssignments((rows) => rows.filter((_, i) => i !== index))
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setAssignments((rows) => [
                      ...rows,
                      { testDefinitionId: "", analystId: "" },
                    ])
                  }
                >
                  <Plus className="h-4 w-4" />
                  Add row
                </Button>
                <Button type="submit" size="sm" disabled={assigning}>
                  {assigning ? "Assigning…" : "Assign tests"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}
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
