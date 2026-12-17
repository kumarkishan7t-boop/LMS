"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity,
  Building2,
  ClipboardCheck,
  FlaskConical,
  TestTubes,
  Users,
} from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { errorMessage, formatRoleLabel } from "@/lib/format";
import type { SampleTestStatus } from "@/lib/types";
import { Alert } from "@/components/ui/alert";

type Stats = {
  samples: number | null;
  tests: number | null;
  pendingReview: number | null;
};

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<Stats>({
    samples: null,
    tests: null,
    pendingReview: null,
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function load() {
      try {
        const [samples, tests, submitted] = await Promise.all([
          apiRequest<{ meta: { total: number } }>("/api/samples?page=1&pageSize=1"),
          apiRequest<{ meta: { total: number } }>("/api/sample-tests?page=1&pageSize=1"),
          apiRequest<{ meta: { total: number } }>(
            "/api/sample-tests?page=1&pageSize=1&status=SUBMITTED",
          ).catch(() => null),
        ]);
        if (!cancelled) {
          setStats({
            samples: samples.meta.total,
            tests: tests.meta.total,
            pendingReview: submitted?.meta.total ?? null,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(errorMessage(err, "Unable to load dashboard summary"));
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const role = user?.role;
  const quickActions: Array<{
    href: string;
    label: string;
    description: string;
    roles?: string[];
  }> = [
    {
      href: "/samples/register",
      label: "Register sample",
      description: "Intake a new laboratory sample",
      roles: ["LAB_STAFF"],
    },
    {
      href: "/samples",
      label: "Browse samples",
      description: "View samples and assigned tests",
    },
    {
      href: "/tests",
      label: "Tests & results",
      description: "Enter, submit and review test results",
    },
    {
      href: "/users",
      label: "Manage users",
      description: "Create and update staff accounts",
      roles: ["ADMIN"],
    },
    {
      href: "/test-definitions",
      label: "Test definitions",
      description: "Maintain test catalogue and parameters",
      roles: ["ADMIN"],
    },
    {
      href: "/activity-logs",
      label: "Activity logs",
      description: "Inspect the audit trail",
      roles: ["ADMIN"],
    },
  ];

  const visibleActions = quickActions.filter(
    (action) => !action.roles || (role && action.roles.includes(role)),
  );

  return (
    <AppShell>
      <PageHeader
        title={`Welcome, ${user?.fullName ?? ""}`}
        description="Overview of laboratory workload and quick actions."
        actions={
          role ? (
            <Badge variant="secondary">{formatRoleLabel(role)}</Badge>
          ) : undefined
        }
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Visible samples
            </CardTitle>
            <FlaskConical className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{stats.samples ?? "…"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Assigned tests
            </CardTitle>
            <TestTubes className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{stats.tests ?? "…"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Awaiting review
            </CardTitle>
            <ClipboardCheck className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{stats.pendingReview ?? "…"}</p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {visibleActions.map((action) => (
          <Card key={action.href} className="transition-colors hover:border-primary/50">
            <CardHeader>
              <CardTitle className="text-base">{action.label}</CardTitle>
              <CardDescription>{action.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Link
                href={action.href}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Open
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>

      {role === "ADMIN" ? (
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <Users className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">Users</CardTitle>
                <CardDescription>Accounts and roles</CardDescription>
              </div>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <Building2 className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">Customers</CardTitle>
                <CardDescription>Client directory</CardDescription>
              </div>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <Activity className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">Audit trail</CardTitle>
                <CardDescription>Every recorded action</CardDescription>
              </div>
            </CardHeader>
          </Card>
        </div>
      ) : null}
    </AppShell>
  );
}
