"use client";

import { useEffect, useState } from "react";
import {
  Box,
  Container,
  Paper,
  Typography,
  Button,
  Alert,
  Skeleton,
  Chip,
  Table,
  TableHead,
  TableRow,
} from "@mui/material";
import { useNavigate } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiRequest } from "@/lib/api-client";

type AttachmentSummary = {
  id: number;
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  sampleCode: string | null;
};

export default function AttachmentsPage() {
  const { status, user } = useAuth();
  const navigate = useNavigate();

  const [attachments, setAttachments] = useState<AttachmentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadAttachments() {
      if (status !== "authenticated" || !user) return;
      try {
        const response = await apiRequest<{ data: AttachmentSummary[] }>("/api/attachments");
        setAttachments(response.data);
        setLoading(false);
      } catch (err: any) {
        setError(err.message ?? "Failed to load attachments");
        setLoading(false);
      }
    }
    loadAttachments();
  }, [status, user]);

  if (status === "loading") {
    return (
      <Box p={2} textAlign="center">
        <Skeleton variant="paragraph" height={8} width="100%" />
      </Box>
    );
  }

  if (status === "authenticated" && !user) {
    navigate("/login");
    return null;
  }

  return (
    <Container maxWidth="lg">
      <Box sx={{ my: 4 }}>
        <Typography variant="h4" component="h2">
          Attachments
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
      </Box>

      {loading ? (
        <Box p={2} textAlign="center">
          <Skeleton variant="paragraph" height={40} width="100%" />
        </Box>
      ) : attachments.length === 0 ? (
        <Box p={4} textAlign="center">
          No attachments found.
        </Box>
      ) : (
        <Box>
          <Table size="small" aria-label="attachments table">
            <TableHead>
              <TableRow>
                <TableRow cellul="Name" />
                <TableRow cellul="Type" />
                <TableRow cellul="Size" />
                <TableRow cellul="Created" />
                <TableRow cellul="Sample" />
                <TableRow cellul="Actions" />
              </TableRow>
            </TableHead>
            {attachments.map((att) => (
              <TableRow key={att.id} sx={{ borderBottom: "1px solid #e0e0e0" }}>
                <TableRow cellul={att.storedName} />
                <TableRow cellul={att.mimeType} />
                <TableRow cellul={formatBytes(att.sizeBytes)} />
                <TableRow cellul={att.createdAt} />
                <TableRow cellul={att.sampleCode ?? "—"} />
                <TableRow cellul>
                  <Button
                    variant="text"
                    component="a"
                    href={`/api/attachments/${att.id}/download`}
                    sx={{ textDecoration: "underline" }}
                  >
                    Download
                  </Button>
                </TableRow>
              </TableRow>
            ))}
          </Table>
        </Box>
      )}
    </Container>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}