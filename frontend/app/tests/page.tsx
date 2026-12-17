"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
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
  formatDateTime,
  formatLabel,
  statusVariant,
} from "@/lib/format";
import type {
  Paginated,
  SampleTestStatus,
  TestListItem,
} from "@/lib/types";

const STATUSES: SampleTestStatus[] = [
  "ASSIGNED",
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "CORRECTION_REQUESTED",
];

export default function TestsPage() {
  const { user } = useAuth();
  const [tests, setTests] = useState<TestListItem[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 0, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (search.trim()) params.set("search", search.trim());
    if (status) params.set("status", status);
    try {
      const response = await apiRequest<Paginated<TestListItem>>(
        `/api/sample-tests?${params.toString()}`,
      );
      setTests(response.data);
      setMeta({
        page: response.meta.page,
        totalPages: response.meta.totalPages,
        total: response.meta.total,
      });
    } catch (err) {
      setError(errorMessage(err, "Failed to load tests"));
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  return (
    <AppShell>
      <PageHeader
        title="Tests & Results"
        description={`${meta.total} test assignment${meta.total === 1 ? "" : "s"} visible to your role`}
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}

      <Card className="mb-4">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search test code, name or sample…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            className="sm:w-56"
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
          <Button variant="outline" onClick={() => void load()}>
            Refresh
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <PageLoader label="Loading tests…" />
          ) : tests.length === 0 ? (
            <EmptyState
              title="No tests found"
              description="Tests appear here once sample staff assign them to an analyst."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Test</TableHead>
                  <TableHead>Sample</TableHead>
                  <TableHead>Analyst</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Flags</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tests.map((test) => (
                  <TableRow key={test.id}>
                    <TableCell>
                      <div className="font-mono text-xs text-muted-foreground">
                        {test.snapshotCode}
                      </div>
                      <div className="font-medium">{test.snapshotName}</div>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/samples/${test.sample.code}`}
                        className="hover:text-primary hover:underline"
                      >
                        <span className="font-mono text-xs">{test.sample.code}</span>
                        <div className="text-xs text-muted-foreground">
                          {test.sample.name}
                        </div>
                      </Link>
                    </TableCell>
                    <TableCell>{test.analyst.fullName}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(test.status)}>
                        {formatLabel(test.status)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {test.hasResult ? (
                          <Badge variant="muted">Result saved</Badge>
                        ) : (
                          <Badge variant="muted">No result</Badge>
                        )}
                        {test.outOfSpecCount > 0 ? (
                          <Badge variant="destructive">
                            {test.outOfSpecCount} out of spec
                          </Badge>
                        ) : null}
                        {test.supersededAt ? (
                          <Badge variant="muted">Superseded</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDateTime(test.updatedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/tests/${test.id}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        Open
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
