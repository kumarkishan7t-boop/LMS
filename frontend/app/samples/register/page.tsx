"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { dateOnlyKey, errorMessage, maskDateInput } from "@/lib/format";
import type { Customer, Paginated, SampleDetail, SamplePriority } from "@/lib/types";

const PRIORITIES: SamplePriority[] = ["LOW", "NORMAL", "HIGH", "URGENT"];

export default function SampleRegisterPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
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
    if (user?.role !== "LAB_STAFF") return;
    let cancelled = false;
    apiRequest<Paginated<Customer>>("/api/customers?page=1&pageSize=100&isActive=true")
      .then((res) => {
        if (!cancelled) setCustomers(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Failed to load customers"));
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (
      !form.name.trim() ||
      !form.customerId ||
      !form.collectionDate ||
      !form.receivedDate ||
      !form.sampleType.trim() ||
      !form.quantity.trim() ||
      !form.unit.trim()
    ) {
      setError("Please fill in all required fields.");
      return;
    }
    const collectionKey = dateOnlyKey(form.collectionDate);
    const receivedKey = dateOnlyKey(form.receivedDate);
    if (!collectionKey || !receivedKey) {
      setError("Enter dates in DD/MM/YYYY format (e.g. 17/12/2026).");
      return;
    }
    if (receivedKey < collectionKey) {
      setError("Received date must be on or after collection date.");
      return;
    }

    const body: Record<string, unknown> = {
      name: form.name.trim(),
      customerId: Number(form.customerId),
      collectionDate: form.collectionDate,
      receivedDate: form.receivedDate,
      sampleType: form.sampleType.trim(),
      quantity: form.quantity.trim(),
      unit: form.unit.trim(),
      priority: form.priority,
    };
    if (form.description.trim()) body.description = form.description.trim();
    if (form.customerSampleRef.trim())
      body.customerSampleRef = form.customerSampleRef.trim();
    if (form.condition.trim()) body.condition = form.condition.trim();
    if (form.remarks.trim()) body.remarks = form.remarks.trim();

    setSubmitting(true);
    try {
      const response = await apiRequest<{ data: SampleDetail }>("/api/samples", {
        method: "POST",
        body: JSON.stringify(body),
      });
      router.push(`/samples/${response.data.code}`);
    } catch (err) {
      setError(errorMessage(err, "Failed to register sample"));
    } finally {
      setSubmitting(false);
    }
  }

  if (user && user.role !== "LAB_STAFF") {
    return (
      <AppShell>
        <PageHeader title="Register sample" />
        <Alert variant="warning">
          Only laboratory staff can register samples.
        </Alert>
        <div className="mt-4">
          <Link href="/samples" className={buttonVariants({ variant: "outline" })}>
            Back to samples
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        title="Register sample"
        description="Record a new sample intake. Fields marked * are required."
        actions={
          <Link
            href="/samples"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        }
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}

      <Card className="max-w-4xl">
        <CardHeader>
          <CardTitle>Sample details</CardTitle>
          <CardDescription>
            The sample code is generated automatically upon submission.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="name">Sample name *</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="e.g. Drinking water — Site A"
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
                <option value="">Select a customer…</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="customerSampleRef">Customer sample reference</Label>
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
                placeholder="e.g. Water, Soil, Blood"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="quantity">Quantity *</Label>
                <Input
                  id="quantity"
                  inputMode="decimal"
                  value={form.quantity}
                  onChange={(e) => update("quantity", e.target.value)}
                  placeholder="e.g. 500"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="unit">Unit *</Label>
                <Input
                  id="unit"
                  value={form.unit}
                  onChange={(e) => update("unit", e.target.value)}
                  placeholder="e.g. mL"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="condition">Condition</Label>
              <Input
                id="condition"
                value={form.condition}
                onChange={(e) => update("condition", e.target.value)}
                placeholder="e.g. Ambient, Chilled"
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
                {submitting ? "Registering…" : "Register sample"}
              </Button>
              <Link
                href="/samples"
                className={buttonVariants({ variant: "outline" })}
              >
                Cancel
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </AppShell>
  );
}
