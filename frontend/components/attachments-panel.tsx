"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Paperclip, Trash2, Upload } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiDownload, apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { errorMessage, formatBytes, formatDateTime } from "@/lib/format";
import type { Attachment } from "@/lib/types";

type AttachmentsPanelProps = {
  testId: number;
  title?: string;
  description?: string;
  canUpload?: boolean;
};

export function AttachmentsPanel({
  testId,
  title = "Supporting documents",
  description = "Attach supporting files to this test. Allowed: PDF, JPEG, PNG, GIF, CSV, XLS/XLSX up to 10 MB.",
  canUpload = true,
}: AttachmentsPanelProps) {
  const { user } = useAuth();
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiRequest<{ data: Attachment[] }>(
        `/api/sample-tests/${testId}/attachments`,
      );
      setAttachments(response.data);
    } catch (err) {
      setError(errorMessage(err, "Failed to load attachments"));
    } finally {
      setLoading(false);
    }
  }, [testId]);

  useEffect(() => {
    setError(null);
    setNotice(null);
    void load();
  }, [load]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setNotice(null);
    if (file.size > 10 * 1024 * 1024) {
      setError("File is larger than the 10 MB limit.");
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      await apiRequest(`/api/sample-tests/${testId}/attachments`, {
        method: "POST",
        body: formData,
      });
      setNotice(`"${file.name}" uploaded.`);
      await load();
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

  function canDelete(attachment: Attachment): boolean {
    if (!user) return false;
    if (user.role !== "ANALYST") return true;
    return attachment.uploadedBy?.id === user.id;
  }

  async function handleDelete(attachment: Attachment) {
    if (!window.confirm(`Delete attachment ${attachment.storedName}?`)) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/sample-tests/${testId}/attachments/${attachment.id}`, {
        method: "DELETE",
      });
      setNotice("Attachment deleted.");
      await load();
    } catch (err) {
      setError(errorMessage(err, "Failed to delete attachment"));
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Paperclip className="h-4 w-4" />
            {title} ({attachments.length})
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {canUpload ? (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent">
            <Upload className="h-4 w-4" />
            {uploading ? "Uploading…" : "Upload document"}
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
      <CardContent className="space-y-3">
        {error ? <Alert variant="destructive">{error}</Alert> : null}
        {notice ? <Alert variant="success">{notice}</Alert> : null}
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading attachments…</p>
        ) : attachments.length === 0 ? (
          <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            No supporting documents attached yet.
          </p>
        ) : (
          <div className="space-y-2">
            {attachments.map((attachment) => (
              <div
                key={attachment.id}
                className="flex flex-col gap-2 rounded-md border border-border p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs">
                    {attachment.storedName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {attachment.mimeType} · {formatBytes(attachment.sizeBytes)}
                    {attachment.uploadedBy
                      ? ` · ${attachment.uploadedBy.fullName}`
                      : ""}{" "}
                    · {formatDateTime(attachment.uploadedAt)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDownload(attachment)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                  {canDelete(attachment) ? (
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
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
