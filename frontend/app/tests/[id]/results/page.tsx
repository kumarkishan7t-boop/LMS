"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Save, Send } from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { AttachmentsPanel } from "@/components/attachments-panel";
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
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { PageLoader } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { errorMessage, formatLabel, statusVariant } from "@/lib/format";
import type { TestDetail } from "@/lib/types";

export default function ResultEntryPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [detail, setDetail] = useState<TestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"save" | "submit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [observations, setObservations] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});

  const applyDetail = useCallback((next: TestDetail) => {
    setDetail(next);
    setObservations(next.result?.observations ?? "");
    const nextValues: Record<string, string> = {};
    for (const param of next.parameterSnapshot) {
      const existing = next.result?.values.find(
        (v) => v.parameterName.toLowerCase() === param.name.toLowerCase(),
      );
      nextValues[param.name] =
        existing?.valueText ??
        (param.dataType === "NUMERIC" ? existing?.valueNumeric ?? "" : "");
    }
    setValues(nextValues);
  }, []);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<{ data: TestDetail }>(
        `/api/sample-tests/${id}`,
      );
      applyDetail(response.data);
    } catch (err) {
      setError(errorMessage(err, "Failed to load test"));
    } finally {
      setLoading(false);
    }
  }, [id, applyDetail]);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  const canEdit =
    !!user &&
    !!detail &&
    user.role === "ANALYST" &&
    detail.analyst.id === user.id &&
    ["ASSIGNED", "DRAFT", "CORRECTION_REQUESTED"].includes(detail.status);

  const missingParameters = useMemo(() => {
    if (!detail) return [];
    return detail.parameterSnapshot
      .filter((param) => !(values[param.name] ?? "").trim())
      .map((param) => param.name);
  }, [detail, values]);

  function buildPayload() {
    if (!detail) return [];
    return detail.parameterSnapshot
      .map((param) => ({
        parameterName: param.name,
        value: (values[param.name] ?? "").trim(),
      }))
      .filter((entry) => entry.value !== "");
  }

  async function saveDraft(): Promise<TestDetail | null> {
    if (!detail) return null;
    const response = await apiRequest<{ data: TestDetail }>(
      `/api/sample-tests/${detail.id}/result`,
      {
        method: "PUT",
        body: JSON.stringify({
          version: detail.version,
          observations: observations.trim() || null,
          values: buildPayload(),
        }),
      },
    );
    applyDetail(response.data);
    return response.data;
  }

  async function handleSave() {
    setError(null);
    setNotice(null);
    setBusy("save");
    try {
      await saveDraft();
      setNotice("Draft saved.");
    } catch (err) {
      setError(errorMessage(err, "Failed to save draft"));
    } finally {
      setBusy(null);
    }
  }

  async function handleSubmit() {
    setError(null);
    setNotice(null);
    if (missingParameters.length > 0) {
      setError(
        `Enter values for all parameters before submitting: ${missingParameters.join(", ")}`,
      );
      return;
    }
    setBusy("submit");
    try {
      const saved = await saveDraft();
      if (!saved) return;
      await apiRequest(`/api/sample-tests/${saved.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ version: saved.version }),
      });
      router.push(`/tests/${saved.id}`);
    } catch (err) {
      setError(errorMessage(err, "Failed to submit result"));
    } finally {
      setBusy(null);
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

  return (
    <AppShell>
      <PageHeader
        title={`Result entry — ${detail.snapshotCode}`}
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
      {notice ? <Alert variant="success" className="mb-4">{notice}</Alert> : null}

      {!canEdit ? (
        <Alert variant="warning">
          {detail.analyst.id !== user?.id || user?.role !== "ANALYST"
            ? "Only the analyst assigned to this test can enter its result."
            : `This test is ${formatLabel(detail.status)} and can no longer be edited.`}
        </Alert>
      ) : (
        <div className="space-y-4">
          {detail.status === "CORRECTION_REQUESTED" ? (
            <Alert variant="warning">
              A correction was requested. Review the latest revision comment on
              the test page, update the values and resubmit.
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Observations</CardTitle>
              <CardDescription>
                Optional notes visible to the reviewer
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                rows={3}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Method notes, deviations, observations…"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Parameter values</CardTitle>
              <CardDescription>
                Values outside the reference range are flagged for the reviewer.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {detail.parameterSnapshot.map((param) => {
                const value = values[param.name] ?? "";
                const numeric = Number(value);
                const outOfSpec =
                  param.dataType === "NUMERIC" &&
                  value.trim() !== "" &&
                  !Number.isNaN(numeric) &&
                  ((param.minValue !== null && numeric < Number(param.minValue)) ||
                    (param.maxValue !== null && numeric > Number(param.maxValue)));
                return (
                  <div key={param.name} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor={`param-${param.name}`}>
                        {param.name}
                        {param.unit ? (
                          <span className="ml-1 text-xs font-normal text-muted-foreground">
                            ({param.unit})
                          </span>
                        ) : null}
                      </Label>
                      <div className="flex items-center gap-2">
                        {outOfSpec ? (
                          <Badge variant="destructive">Out of spec</Badge>
                        ) : null}
                        <span className="text-xs text-muted-foreground">
                          {param.dataType === "NUMERIC"
                            ? `Range ${param.minValue ?? "?"} – ${param.maxValue ?? "?"}`
                            : param.dataType === "QUALITATIVE"
                              ? "Select one option"
                              : "Text"}
                        </span>
                      </div>
                    </div>
                    {param.dataType === "QUALITATIVE" ? (
                      <Select
                        id={`param-${param.name}`}
                        value={value}
                        onChange={(e) =>
                          setValues((prev) => ({
                            ...prev,
                            [param.name]: e.target.value,
                          }))
                        }
                      >
                        <option value="">Select result…</option>
                        {(param.options ?? []).map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        id={`param-${param.name}`}
                        inputMode={
                          param.dataType === "NUMERIC" ? "decimal" : "text"
                        }
                        value={value}
                        onChange={(e) =>
                          setValues((prev) => ({
                            ...prev,
                            [param.name]: e.target.value,
                          }))
                        }
                      />
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

           <div className="mt-4">
        <AttachmentsPanel
          testId={detail.id}
          title="Supporting documents"
          description="Upload supporting documents for this test (PDF, JPEG, PNG, GIF, CSV, XLS/XLSX up to 10 MB). Available while entering results and for reviewers."
        />
      </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => void handleSave()}
              disabled={busy !== null}
            >
              <Save className="h-4 w-4" />
              {busy === "save" ? "Saving…" : "Save draft"}
            </Button>
            <Button onClick={() => void handleSubmit()} disabled={busy !== null}>
              <Send className="h-4 w-4" />
              {busy === "submit" ? "Submitting…" : "Save & submit for review"}
            </Button>
            {missingParameters.length > 0 ? (
              <span className="text-xs text-muted-foreground">
                {missingParameters.length} parameter
                {missingParameters.length === 1 ? "" : "s"} still empty
              </span>
            ) : null}
          </div>
        </div>
      )}

     
    </AppShell>
  );
}
