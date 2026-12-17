"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState, PageLoader } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { errorMessage } from "@/lib/format";
import type { Paginated, TestDataType, TestDefinition } from "@/lib/types";

type ParameterRow = {
  name: string;
  unit: string;
  dataType: TestDataType;
  minValue: string;
  maxValue: string;
  options: string;
};

const DEFAULT_QUALITATIVE_OPTIONS = "Positive, Negative, Undefined";

const emptyParameter: ParameterRow = {
  name: "",
  unit: "",
  dataType: "NUMERIC",
  minValue: "",
  maxValue: "",
  options: DEFAULT_QUALITATIVE_OPTIONS,
};

const emptyForm = {
  code: "",
  name: "",
  description: "",
  method: "",
  isActive: true,
  parameters: [{ ...emptyParameter }] as ParameterRow[],
};

export default function TestDefinitionsPage() {
  const { user } = useAuth();
  const [definitions, setDefinitions] = useState<TestDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const canManage = user?.role === "ADMIN";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<Paginated<TestDefinition>>(
        "/api/test-definitions?page=1&pageSize=100",
      );
      setDefinitions(response.data);
    } catch (err) {
      setError(errorMessage(err, "Failed to load test definitions"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  function openCreate() {
    setEditingId(null);
    setForm({ ...emptyForm, parameters: [{ ...emptyParameter }] });
    setShowForm(true);
    setError(null);
    setNotice(null);
  }

  function openEdit(def: TestDefinition) {
    setEditingId(def.id);
    setForm({
      code: def.code,
      name: def.name,
      description: def.description ?? "",
      method: def.method ?? "",
      isActive: def.isActive,
      parameters: def.parameters.map((p) => ({
        name: p.name,
        unit: p.unit ?? "",
        dataType: p.dataType,
        minValue: p.minValue ?? "",
        maxValue: p.maxValue ?? "",
        options: (p.options ?? []).join(", "),
      })),
    });
    setShowForm(true);
    setError(null);
    setNotice(null);
  }

  function updateParameter(index: number, patch: Partial<ParameterRow>) {
    setForm((prev) => ({
      ...prev,
      parameters: prev.parameters.map((p, i) =>
        i === index ? { ...p, ...patch } : p,
      ),
    }));
  }

  function parseOptions(value: string): string[] {
    return value
      .split(",")
      .map((option) => option.trim())
      .filter((option) => option.length > 0);
  }

  function buildParameters() {
    return form.parameters.map((p, index) => {
      const base: Record<string, unknown> = {
        name: p.name.trim(),
        dataType: p.dataType,
        sortOrder: index,
      };
      if (p.unit.trim()) base.unit = p.unit.trim();
      if (p.dataType === "NUMERIC") {
        base.minValue = p.minValue.trim();
        base.maxValue = p.maxValue.trim();
      }
      if (p.dataType === "QUALITATIVE") {
        base.options = parseOptions(p.options);
      }
      return base;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!form.name.trim()) {
      setError("Test name is required.");
      return;
    }
    if (!editingId && !form.code.trim()) {
      setError("Test code is required.");
      return;
    }
    if (form.parameters.some((p) => !p.name.trim())) {
      setError("Every parameter needs a name.");
      return;
    }
    if (
      form.parameters.some(
        (p) =>
          p.dataType === "NUMERIC" &&
          (!p.minValue.trim() || !p.maxValue.trim()),
      )
    ) {
      setError("Numeric parameters require both a minimum and maximum value.");
      return;
    }
    if (
      form.parameters.some(
        (p) => p.dataType === "QUALITATIVE" && parseOptions(p.options).length < 2,
      )
    ) {
      setError("Qualitative parameters require at least two options.");
      return;
    }
    if (
      form.parameters.some((p) => {
        if (p.dataType !== "QUALITATIVE") return false;
        const keys = parseOptions(p.options).map((option) => option.toLowerCase());
        return new Set(keys).size !== keys.length;
      })
    ) {
      setError("Qualitative options must be unique within a parameter.");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const body: Record<string, unknown> = {
          name: form.name.trim(),
          description: form.description.trim() || null,
          method: form.method.trim() || null,
          isActive: form.isActive,
          parameters: buildParameters(),
        };
        await apiRequest(`/api/test-definitions/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        setNotice("Test definition updated.");
      } else {
        const body: Record<string, unknown> = {
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          parameters: buildParameters(),
        };
        if (form.description.trim()) body.description = form.description.trim();
        if (form.method.trim()) body.method = form.method.trim();
        await apiRequest("/api/test-definitions", {
          method: "POST",
          body: JSON.stringify(body),
        });
        setNotice("Test definition created.");
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ ...emptyForm, parameters: [{ ...emptyParameter }] });
      await load();
    } catch (err) {
      setError(errorMessage(err, "Failed to save test definition"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Test Definitions"
        description="Catalogue of tests and their frozen parameter specifications"
        actions={
          canManage ? (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New test definition
            </Button>
          ) : null
        }
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}
      {notice ? <Alert variant="success" className="mb-4">{notice}</Alert> : null}

      {showForm && canManage ? (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle>
              {editingId ? `Edit ${form.code}` : "New test definition"}
            </CardTitle>
            <CardDescription>
              {editingId
                ? "Updates only affect newly assigned tests; existing tests keep their parameter snapshot."
                : "Define the code, method and parameters for a new test."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="def-code">Code *</Label>
                  <Input
                    id="def-code"
                    value={form.code}
                    disabled={editingId !== null}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="e.g. PH-001"
                    className="font-mono uppercase"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="def-name">Name *</Label>
                  <Input
                    id="def-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="def-method">Method</Label>
                  <Input
                    id="def-method"
                    value={form.method}
                    onChange={(e) => setForm({ ...form, method: e.target.value })}
                  />
                </div>
                {editingId ? (
                  <label className="flex items-center gap-2 self-end pb-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) =>
                        setForm({ ...form, isActive: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-input accent-teal-500"
                    />
                    Active
                  </label>
                ) : null}
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="def-description">Description</Label>
                  <Textarea
                    id="def-description"
                    rows={2}
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">
                      Parameters ({form.parameters.length})
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Numeric parameters need min/max; qualitative parameters use a
                      list of allowed options; text parameters are free text.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        parameters: [...prev.parameters, { ...emptyParameter }],
                      }))
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add parameter
                  </Button>
                </div>
                {form.parameters.map((param, index) => (
                  <div
                    key={index}
                    className="grid gap-3 rounded-lg border border-border p-3 md:grid-cols-12"
                  >
                    <div className="space-y-1 md:col-span-3">
                      <Label>Name</Label>
                      <Input
                        value={param.name}
                        onChange={(e) =>
                          updateParameter(index, { name: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <Label>Unit</Label>
                      <Input
                        value={param.unit}
                        onChange={(e) =>
                          updateParameter(index, { unit: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <Label>Type</Label>
                      <Select
                        value={param.dataType}
                        onChange={(e) =>
                          updateParameter(index, {
                            dataType: e.target.value as TestDataType,
                          })
                        }
                      >
                        <option value="NUMERIC">Numeric</option>
                        <option value="TEXT">Text</option>
                        <option value="QUALITATIVE">Qualitative</option>
                      </Select>
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <Label>Min</Label>
                      <Input
                        value={param.minValue}
                        disabled={param.dataType !== "NUMERIC"}
                        onChange={(e) =>
                          updateParameter(index, { minValue: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <Label>Max</Label>
                      <Input
                        value={param.maxValue}
                        disabled={param.dataType !== "NUMERIC"}
                        onChange={(e) =>
                          updateParameter(index, { maxValue: e.target.value })
                        }
                      />
                    </div>
                    <div className="flex items-end md:col-span-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Remove parameter"
                        disabled={form.parameters.length === 1}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            parameters: prev.parameters.filter(
                              (_, i) => i !== index,
                            ),
                          }))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    {param.dataType === "QUALITATIVE" ? (
                      <div className="space-y-1 md:col-span-12">
                        <Label>Options (comma separated) *</Label>
                        <Input
                          value={param.options}
                          onChange={(e) =>
                            updateParameter(index, { options: e.target.value })
                          }
                          placeholder="Positive, Negative, Undefined"
                        />
                        <p className="text-xs text-muted-foreground">
                          Analysts pick one of these values from a dropdown when
                          entering the result.
                        </p>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <Button type="submit" disabled={saving}>
                  {saving
                    ? "Saving…"
                    : editingId
                      ? "Save changes"
                      : "Create test definition"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <PageLoader label="Loading test definitions…" />
          ) : definitions.length === 0 ? (
            <EmptyState title="No test definitions found" />
          ) : (
            <div className="divide-y divide-border">
              {definitions.map((def) => (
                <div key={def.id} className="p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          {def.code}
                        </span>
                        <span className="font-medium">{def.name}</span>
                        <Badge variant={def.isActive ? "success" : "muted"}>
                          {def.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      {def.method ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Method: {def.method}
                        </p>
                      ) : null}
                      {def.description ? (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {def.description}
                        </p>
                      ) : null}
                    </div>
                    {canManage ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEdit(def)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                    ) : null}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {def.parameters.map((param) => (
                      <span
                        key={param.id}
                        className="rounded-md border border-border bg-muted/40 px-2 py-1 text-xs"
                      >
                        {param.name}
                        {param.unit ? ` (${param.unit})` : ""}
                        {param.dataType === "NUMERIC"
                          ? ` · ${param.minValue}–${param.maxValue}`
                          : param.dataType === "QUALITATIVE"
                            ? ` · ${(param.options ?? []).join(" / ")}`
                            : " · text"}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
