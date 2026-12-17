"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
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
  dateOnlyKey,
  errorMessage,
  formatDateTime,
  maskDateInput,
} from "@/lib/format";
import type { ActivityLog, Paginated } from "@/lib/types";

function dayBoundaryIso(value: string, endOfDay: boolean): string | null {
  const key = dateOnlyKey(value);
  if (!key) return null;
  const [year, month, day] = key.split("-").map(Number);
  const date = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export default function ActivityLogsPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 0, total: 0 });
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    entityType: "",
    entityId: "",
    action: "",
    actorId: "",
    from: "",
    to: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user?.role === "ADMIN";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: String(page), pageSize: "25" });
    if (filters.entityType.trim())
      params.set("entityType", filters.entityType.trim());
    if (filters.entityId.trim()) params.set("entityId", filters.entityId.trim());
    if (filters.action.trim()) params.set("action", filters.action.trim());
    if (filters.actorId.trim()) params.set("actorId", filters.actorId.trim());
    const fromIso = dayBoundaryIso(filters.from, false);
    const toIso = dayBoundaryIso(filters.to, true);
    if (fromIso) params.set("from", fromIso);
    if (toIso) params.set("to", toIso);
    try {
      const response = await apiRequest<Paginated<ActivityLog>>(
        `/api/activity-logs?${params.toString()}`,
      );
      setLogs(response.data);
      setMeta({
        page: response.meta.page,
        totalPages: response.meta.totalPages,
        total: response.meta.total,
      });
    } catch (err) {
      setError(errorMessage(err, "Failed to load activity logs"));
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    if (!isAdmin) return;
    void load();
  }, [isAdmin, load]);

  if (!isAdmin) {
    return (
      <AppShell>
        <PageHeader title="Activity Logs" />
        <Alert variant="warning">
          The audit trail is restricted to administrators.
        </Alert>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        title="Activity Logs"
        description={`${meta.total} recorded event${meta.total === 1 ? "" : "s"}`}
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        }
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}

      <Card className="mb-4">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="filter-entity">Entity type</Label>
            <Input
              id="filter-entity"
              placeholder="e.g. SAMPLE"
              value={filters.entityType}
              onChange={(e) => {
                setFilters({ ...filters, entityType: e.target.value });
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="filter-entity-id">Entity ID</Label>
            <Input
              id="filter-entity-id"
              value={filters.entityId}
              onChange={(e) => {
                setFilters({ ...filters, entityId: e.target.value });
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="filter-action">Action</Label>
            <Input
              id="filter-action"
              placeholder="e.g. SAMPLE_REGISTERED"
              value={filters.action}
              onChange={(e) => {
                setFilters({ ...filters, action: e.target.value });
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="filter-actor">Actor ID</Label>
            <Input
              id="filter-actor"
              type="number"
              min={1}
              value={filters.actorId}
              onChange={(e) => {
                setFilters({ ...filters, actorId: e.target.value });
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="filter-from">From (dd/mm/yyyy)</Label>
            <Input
              id="filter-from"
              placeholder="dd/mm/yyyy"
              inputMode="numeric"
              maxLength={10}
              value={filters.from}
              onChange={(e) => {
                setFilters({ ...filters, from: maskDateInput(e.target.value) });
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="filter-to">To (dd/mm/yyyy)</Label>
            <Input
              id="filter-to"
              placeholder="dd/mm/yyyy"
              inputMode="numeric"
              maxLength={10}
              value={filters.to}
              onChange={(e) => {
                setFilters({ ...filters, to: maskDateInput(e.target.value) });
                setPage(1);
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <PageLoader label="Loading activity logs…" />
          ) : logs.length === 0 ? (
            <EmptyState title="No activity logs found" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id} className="align-top">
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(log.createdAt)}
                    </TableCell>
                    <TableCell>
                      {log.actor ? (
                        <>
                          <div className="font-medium">{log.actor.fullName}</div>
                          <div className="text-xs text-muted-foreground">
                            {log.actor.email}
                          </div>
                        </>
                      ) : (
                        "System"
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{log.action}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {log.entityType} #{log.entityId}
                    </TableCell>
                    <TableCell className="max-w-md">
                      <details className="text-xs">
                        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                          Show changes
                        </summary>
                        <div className="mt-2 grid gap-2">
                          <div>
                            <p className="mb-1 font-medium text-muted-foreground">
                              Before
                            </p>
                            <pre className="overflow-auto rounded bg-muted/50 p-2 text-[11px]">
                              {JSON.stringify(log.before, null, 2) ?? "null"}
                            </pre>
                          </div>
                          <div>
                            <p className="mb-1 font-medium text-muted-foreground">
                              After
                            </p>
                            <pre className="overflow-auto rounded bg-muted/50 p-2 text-[11px]">
                              {JSON.stringify(log.after, null, 2) ?? "null"}
                            </pre>
                          </div>
                        </div>
                      </details>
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
