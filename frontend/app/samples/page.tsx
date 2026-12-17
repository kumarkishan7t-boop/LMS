"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, PageLoader } from "@/components/ui/skeleton";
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
  formatDate,
  formatLabel,
  priorityVariant,
  statusVariant,
} from "@/lib/format";
import type {
  Paginated,
  Sample,
  SamplePriority,
  SampleStatus,
  UserAccount,
} from "@/lib/types";

const STATUSES: SampleStatus[] = [
  "REGISTERED",
  "TESTS_ASSIGNED",
  "IN_TESTING",
  "UNDER_REVIEW",
  "APPROVED",
  "REPORT_GENERATED",
];
const PRIORITIES: SamplePriority[] = ["LOW", "NORMAL", "HIGH", "URGENT"];

export default function SamplesPage() {
  const { user } = useAuth();
  const [samples, setSamples] = useState<Sample[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 0, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [staffUsers, setStaffUsers] = useState<UserAccount[]>([]);
  const [reviewerUsers, setReviewerUsers] = useState<UserAccount[]>([]);
  const [bulkStaffId, setBulkStaffId] = useState("");
  const [bulkReviewerId, setBulkReviewerId] = useState("");
  const [assigning, setAssigning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (search.trim()) params.set("search", search.trim());
    if (status) params.set("status", status);
    if (priority) params.set("priority", priority);
    try {
      const response = await apiRequest<Paginated<Sample>>(
        `/api/samples?${params.toString()}`,
      );
      setSamples(response.data);
      setMeta({
        page: response.meta.page,
        totalPages: response.meta.totalPages,
        total: response.meta.total,
      });
    } catch (err) {
      setError(errorMessage(err, "Failed to load samples"));
    } finally {
      setLoading(false);
    }
  }, [page, search, status, priority]);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  useEffect(() => {
    if (user?.role !== "ADMIN") return;
    const loadRole = (
      role: "LAB_STAFF" | "REVIEWER",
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
  }, [user]);

  function toggleSelected(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleBulkAssign() {
    if (selectedIds.size === 0) return;
    if (!bulkStaffId && !bulkReviewerId) {
      setError("Choose a lab staff member and/or a reviewer to assign.");
      return;
    }
    setAssigning(true);
    setError(null);
    setNotice(null);
    try {
      const response = await apiRequest<{
        data: {
          updated: number;
          skipped: Array<{ id: number; code?: string; reason: string }>;
        };
      }>("/api/samples/bulk-assignment", {
        method: "POST",
        body: JSON.stringify({
          sampleIds: Array.from(selectedIds),
          ...(bulkStaffId ? { staffId: Number(bulkStaffId) } : {}),
          ...(bulkReviewerId ? { reviewerId: Number(bulkReviewerId) } : {}),
        }),
      });
      const skipped = response.data.skipped;
      setNotice(
        `Assigned ${response.data.updated} sample${response.data.updated === 1 ? "" : "s"}.` +
          (skipped.length > 0
            ? ` ${skipped.length} skipped (${skipped
                .map((s) => `${s.code ?? `#${s.id}`}: ${s.reason}`)
                .join("; ")}).`
            : ""),
      );
      setSelectedIds(new Set());
      setBulkStaffId("");
      setBulkReviewerId("");
      await load();
    } catch (err) {
      setError(errorMessage(err, "Failed to assign samples"));
    } finally {
      setAssigning(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Samples"
        description={`${meta.total} sample${meta.total === 1 ? "" : "s"} visible to your role`}
        actions={
          user?.role === "LAB_STAFF" ? (
            <Link
              href="/samples/register"
              className={buttonVariants({ size: "sm" })}
            >
              <Plus className="h-4 w-4" />
              Register sample
            </Link>
          ) : null
        }
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}
      {notice ? <Alert variant="success" className="mb-4">{notice}</Alert> : null}

      <Card className="mb-4">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search code, name, customer or reference…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            className="sm:w-48"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {formatLabel(value)}
              </option>
            ))}
          </Select>
          <Select
            className="sm:w-40"
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All priorities</option>
            {PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
          <Button variant="outline" onClick={() => void load()}>
            Refresh
          </Button>
        </CardContent>
      </Card>

      {user?.role === "ADMIN" && selectedIds.size > 0 ? (
        <Card className="mb-4">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <p className="text-sm font-medium sm:mr-auto sm:self-center">
              {selectedIds.size} sample{selectedIds.size === 1 ? "" : "s"}{" "}
              selected
            </p>
            <div className="space-y-1 sm:w-64">
              <label className="text-xs text-muted-foreground">Lab staff</label>
              <Select
                value={bulkStaffId}
                onChange={(e) => setBulkStaffId(e.target.value)}
              >
                <option value="">Keep / unassigned</option>
                {staffUsers.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.fullName} — {staff.email}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1 sm:w-64">
              <label className="text-xs text-muted-foreground">Reviewer</label>
              <Select
                value={bulkReviewerId}
                onChange={(e) => setBulkReviewerId(e.target.value)}
              >
                <option value="">Keep / unassigned</option>
                {reviewerUsers.map((reviewer) => (
                  <option key={reviewer.id} value={reviewer.id}>
                    {reviewer.fullName} — {reviewer.email}
                  </option>
                ))}
              </Select>
            </div>
            <Button size="sm" disabled={assigning} onClick={() => void handleBulkAssign()}>
              {assigning ? "Assigning…" : "Assign selected"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <PageLoader label="Loading samples…" />
          ) : samples.length === 0 ? (
            <EmptyState
              title="No samples found"
              description="Try adjusting the filters or register a new sample."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {user?.role === "ADMIN" ? (
                    <TableHead className="w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all samples on this page"
                        checked={
                          samples.length > 0 &&
                          samples.every((s) => selectedIds.has(s.id))
                        }
                        onChange={(e) =>
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            for (const sample of samples) {
                              if (e.target.checked) next.add(sample.id);
                              else next.delete(sample.id);
                            }
                            return next;
                          })
                        }
                      />
                    </TableHead>
                  ) : null}
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Lab staff</TableHead>
                  <TableHead>Reviewer</TableHead>
                  <TableHead>Received</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {samples.map((sample) => (
                  <TableRow key={sample.id}>
                    {user?.role === "ADMIN" ? (
                      <TableCell>
                        <input
                          type="checkbox"
                          aria-label={`Select sample ${sample.code}`}
                          checked={selectedIds.has(sample.id)}
                          onChange={() => toggleSelected(sample.id)}
                        />
                      </TableCell>
                    ) : null}
                    <TableCell className="font-mono text-xs">{sample.code}</TableCell>
                    <TableCell className="font-medium">{sample.name}</TableCell>
                    <TableCell>{sample.customer.name}</TableCell>
                    <TableCell>{sample.sampleType}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(sample.status)}>
                        {formatLabel(sample.status)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={priorityVariant(sample.priority)}>
                        {sample.priority}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {sample.staff?.fullName ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {sample.reviewer?.fullName ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(sample.receivedDate)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/samples/${sample.code}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        View
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {meta.totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {meta.page} of {meta.totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
