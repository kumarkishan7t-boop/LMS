"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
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
import { errorMessage, maskDateInput } from "@/lib/format";
import type { Customer, Paginated, SampleDetail, SamplePriority } from "@/lib/types";

const PRIORITIES: SamplePriority[] = ["LOW", "NORMAL", "HIGH", "URGENT"];

export default function EditSamplePage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sampleId, setSampleId] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [version, setVersion] = useState<number | null>(null);
  const [editable, setEditable] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    customerId: "",
    customerSampleRef: "",
    collectionDate: "",
    receivedDate: "",
    sampleType: "",
    quantity: "",
    unit: "",
    condition: "",
    priority: "NORMAL" as SamplePriority,
    remarks: "",
  });

  useEffect(() => {
    if (!user || user.role !== "LAB_STAFF" || !code) return;
    let cancelled = false;
    Promise.all([
      apiRequest<{ data: SampleDetail }>(
        `/api/samples/by-code/${encodeURIComponent(code)}`,
      ),
      apiRequest<Paginated<Customer>>("/api/customers?page=1&pageSize=100"),
    ])
      .then(([sampleRes, customerRes]) => {
        if (cancelled) return;
        const sample = sampleRes.data;
        setSampleId(sample.id);
        setVersion(sample.version);
        setEditable(sample.status === "REGISTERED");
        setCustomers(customerRes.data);
        setForm({
          name: sample.name,
          description: sample.description ?? "",
          customerId: String(sample.customer.id),
          customerSampleRef: sample.customerSampleRef ?? "",
          collectionDate: sample.collectionDate,
          receivedDate: sample.receivedDate,
          sampleType: sample.sampleType,
          quantity: sample.quantity,
          unit: sample.unit,
          condition: sample.condition ?? "",
          priority: sample.priority,
          remarks: sample.remarks ?? "",
        });
        setLoaded(true);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(errorMessage(err, "Failed to load sample"));
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user, code]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (version === null || sampleId === null) return;
    setError(null);
    const body = {
      version,
      name: form.name.trim(),
      description: form.description.trim() || null,
      customerId: Number(form.customerId),
      customerSampleRef: form.customerSampleRef.trim() || null,
      collectionDate: form.collectionDate,
      receivedDate: form.receivedDate,
      sampleType: form.sampleType.trim(),
      quantity: form.quantity.trim(),
      unit: form.unit.trim(),
      condition: form.condition.trim() || null,
      priority: form.priority,
      remarks: form.remarks.trim() || null,
    };
    setSubmitting(true);
    try {
      await apiRequest(`/api/samples/${sampleId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      router.push(`/samples/${code}`);
    } catch (err) {
      setError(errorMessage(err, "Failed to update sample"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Edit sample"
        description="Samples can only be edited while their status is Registered."
        actions={
          <Link
            href={`/samples/${code}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        }
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}

      {!loaded ? (
        <PageLoader label="Loading sample…" />
      ) : user?.role !== "LAB_STAFF" ? (
        <Alert variant="warning">Only laboratory staff can edit samples.</Alert>
      ) : !editable ? (
        <Alert variant="warning">
          This sample can no longer be edited because tests have already been
          assigned or its status has moved past Registered.
        </Alert>
      ) : (
        <Card className="max-w-4xl">
          <CardHeader>
            <CardTitle>Sample details</CardTitle>
            <CardDescription>Update fields and save your changes.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="name">Sample name *</Label>
                <Input
                  id="name"
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  rows={3}
                  value={form.description}
                  onChange={(e) => update("description", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="customerId">Customer *</Label>
                <Select
                  id="customerId"
                  value={form.customerId}
                  onChange={(e) => update("customerId", e.target.value)}
                >
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                      {customer.isActive ? "" : " (inactive)"}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="customerSampleRef">Customer reference</Label>
                <Input
                  id="customerSampleRef"
                  value={form.customerSampleRef}
                  onChange={(e) => update("customerSampleRef", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="collectionDate">Collection date *</Label>
                <Input
                  id="collectionDate"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={form.collectionDate}
                  onChange={(e) =>
                    update("collectionDate", maskDateInput(e.target.value))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="receivedDate">Received date *</Label>
                <Input
                  id="receivedDate"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={form.receivedDate}
                  onChange={(e) =>
                    update("receivedDate", maskDateInput(e.target.value))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sampleType">Sample type *</Label>
                <Input
                  id="sampleType"
                  value={form.sampleType}
                  onChange={(e) => update("sampleType", e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="quantity">Quantity *</Label>
                  <Input
                    id="quantity"
                    value={form.quantity}
                    onChange={(e) => update("quantity", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="unit">Unit *</Label>
                  <Input
                    id="unit"
                    value={form.unit}
                    onChange={(e) => update("unit", e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="condition">Condition</Label>
                <Input
                  id="condition"
                  value={form.condition}
                  onChange={(e) => update("condition", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="priority">Priority</Label>
                <Select
                  id="priority"
                  value={form.priority}
                  onChange={(e) => update("priority", e.target.value as SamplePriority)}
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="remarks">Remarks</Label>
                <Textarea
                  id="remarks"
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => update("remarks", e.target.value)}
                />
              </div>
              <div className="flex gap-2 md:col-span-2">
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Saving…" : "Save changes"}
                </Button>
                <Link
                  href={`/samples/${code}`}
                  className={buttonVariants({ variant: "outline" })}
                >
                  Cancel
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </AppShell>
  );
}
