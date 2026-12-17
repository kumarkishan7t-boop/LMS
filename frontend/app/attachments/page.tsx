"use client";

import { useCallback, useState } from "react";
import { Download, Paperclip, Trash2, Upload } from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiDownload, apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { errorMessage, formatBytes, formatDateTime } from "@/lib/format";
import type { Attachment } from "@/lib/types";

export default function AttachmentsPage() {
  const { user } = useAuth();
  const [testId, setTestId] = useState("");
  const [loadedTestId, setLoadedTestId] = useState<number | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async (id: number) => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const response = await apiRequest<{ data: Attachment[] }>(
        `/api/sample-tests/${id}/attachments`,
      );
      setAttachments(response.data);
      setLoadedTestId(id);
    } catch (err) {
      setAttachments([]);
      setLoadedTestId(null);
      setError(errorMessage(err, "Failed to load attachments"));
    } finally {
      setLoading(false);
    }
  }, []);

  function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const id = Number(testId);
    if (!Number.isInteger(id) || id <= 0) {
      setError("Enter a valid sample test ID.");
      return;
    }
    void load(id);
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !loadedTestId) return;
    setError(null);
    setNotice(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      await apiRequest(`/api/sample-tests/${loadedTestId}/attachments`, {
        method: "POST",
        body: formData,
      });
      setNotice("Attachment uploaded.");
      await load(loadedTestId);
    } catch (err) {
      setError(errorMessage(err, "Failed to upload attachment"));
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(attachment: Attachment) {
    setError(null);
    try {
      const blob = await apiDownload(
        `/api/sample-tests/download/${attachment.storedName}`,
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = attachment.storedName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(errorMessage(err, "Failed to download attachment"));
    }
  }

  async function handleDelete(attachment: Attachment) {
    if (!window.confirm(`Delete attachment ${attachment.storedName}?`)) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(
        `/api/sample-tests/${loadedTestId}/attachments/${attachment.id}`,
        {
          method: "DELETE",
        },
      );
      setNotice("Attachment deleted.");
      if (loadedTestId) await load(loadedTestId);
    } catch (err) {
      setError(errorMessage(err, "Failed to delete attachment"));
    }
  }

  const canUpload =
    user?.role === "ANALYST" ||
    user?.role === "LAB_STAFF" ||
    user?.role === "REVIEWER" ||
    user?.role === "ADMIN";

  return (
    <AppShell>
      <PageHeader
        title="Attachments"
        description="Files are attached to a test assignment. Look up a test ID to view its attachments."
      />

      {error ? <Alert variant="destructive" className="mb-4">{error}</Alert> : null}
      {notice ? <Alert variant="success" className="mb-4">{notice}</Alert> : null}

      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Paperclip className="h-4 w-4" />
            Select a test
          </CardTitle>
          <CardDescription>
            Open a test from the Tests page to find its numeric ID in the URL.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLookup} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="test-id">Sample test ID</Label>
              <Input
                id="test-id"
                type="number"
                min={1}
                value={testId}
                onChange={(e) => setTestId(e.target.value)}
                placeholder="e.g. 12"
              />
            </div>
            <Button type="submit" disabled={loading}>
              {loading ? "Loading…" : "Load attachments"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {loadedTestId ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
            <div>
              <CardTitle>Test #{loadedTestId} attachments</CardTitle>
              <CardDescription>
                {attachments.length} file{attachments.length === 1 ? "" : "s"} ·
                maximum 10 MB each
              </CardDescription>
            </div>
            {canUpload ? (
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent">
                <Upload className="h-4 w-4" />
                {uploading ? "Uploading…" : "Upload file"}
                <input
                  type="file"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => void handleUpload(e)}
                  accept=".pdf,.jpg,.jpeg,.png,.gif,.csv,.xlsx,.xls"
                />
              </label>
            ) : null}
          </CardHeader>
          <CardContent className="p-0">
            {attachments.length === 0 ? (
              <EmptyState
                title="No attachments"
                description="Upload a file to attach it to this test."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Stored name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead>Uploaded</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {attachments.map((attachment) => (
                    <TableRow key={attachment.id}>
                      <TableCell className="font-mono text-xs">
                        {attachment.storedName}
                      </TableCell>
                      <TableCell>{attachment.mimeType}</TableCell>
                      <TableCell>{formatBytes(attachment.sizeBytes)}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDateTime(attachment.uploadedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void handleDownload(attachment)}
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </Button>
                          {canUpload ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Delete attachment"
                              onClick={() => void handleDelete(attachment)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}
    </AppShell>
  );
}
