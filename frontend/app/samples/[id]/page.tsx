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
  Grid,
} from "@mui/material";
import { useNavigate, useParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiRequest } from "@/lib/api-client";

type ParameterEntry = {
  name: string;
  unit: string | null;
  dataType: "NUMERIC" | "TEXT";
  minValue: string | null;
  maxValue: string | null;
  sortOrder: number;
};

type TestSummary = {
  id: number;
  status:
    | "ASSIGNED"
    | "DRAFT"
    | "SUBMITTED"
    | "APPROVED"
    | "REJECTED"
    | "CORRECTION_REQUESTED";
  version: number;
  snapshotCode: string;
  snapshotName: string;
  snapshotMethod: string | null;
  parameterSnapshot: ParameterEntry[];
  analyst: { id: number; fullName: string; email: string } | null;
  assignedBy: { id: number; fullName: string } | null;
  assignedAt: string;
  submittedAt: string | null;
  decidedAt: string | null;
  supersedesId: number | null;
  supersededAt: string | null;
  result: {
    id: number;
    observations: string | null;
    version: number;
    enteredBy: { id: number; fullName: string } | null;
    values: Array<{
      id: number;
      parameterName: string;
      unit: string | null;
      dataType: "NUMERIC" | "TEXT";
      minValue: string | null;
      maxValue: string | null;
      valueText: string | null;
      valueNumeric: string | null;
      isOutOfSpec: boolean;
      sortOrder: number;
    }>;
  } | null;
};

type SampleDetail = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  customer: { id: number; name: string } | null;
  customerSampleRef: string | null;
  collectionDate: string;
  receivedDate: string;
  sampleType: string;
  quantity: string;
  unit: string;
  condition: string | null;
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  remarks: string | null;
  status: "REGISTERED" | "TESTS_ASSIGNED" | "IN_TESTING" | "UNDER_REVIEW" | "APPROVED" | "REPORT_GENERATED";
  version: number;
  registeredAt: string;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: number; fullName: string };
  tests: TestSummary[];
};

export default function SampleDetailPage() {
  const { status, user } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();

  const [detail, setDetail] = useState<SampleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadDetail() {
      if (status !== "authenticated" || !user || !id) return;
      try {
        const response = await apiRequest<{ data: SampleDetail }>(
          `/api/samples/${id}`,
        );
        setDetail(response.data);
        setLoading(false);
      } catch (err: any) {
        setError(err.message ?? "Failed to load sample detail");
        setLoading(false);
      }
    }
    loadDetail();
  }, [status, user, id]);

  if (status === "loading") {
    return <Box p={2} textAlign="center"><Skeleton variant="paragraph" height={40} width="100%" /></Box>;
  }

  if (status === "authenticated" && !user) {
    navigate("/login");
    return null;
  }

  if (!id) {
    return <Box>Sample ID required</Box>;
  }

  if (!detail) {
    return <Box p={4} textAlign="center"><Alert severity="info">Loading sample detail...</Alert></Box>;
  }

  const canEdit =
    user.role === "LAB_STAFF" ||
    (user.role === "ANALYST" && detail.createdBy.id === user.id);

  return (
    <Container maxWidth="lg">
      <Box sx={{ my: 4 }}>
        <Typography variant="h4" component="h2">
          Sample {detail.code} — {detail.name}
        </Typography>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      <Paper sx={{ p: 3, my: 3 }}>
        <Grid container spacing={3}>
          <Grid item xs={12} sm={6}>
            <Typography variant="h6">Basic Info</Typography>
            <Grid container spacing={2}>
              <Grid item>
                <Typography>Code:</Typography>
                <Typography component="code">{detail.code}</Typography>
              </Grid>
              <Grid item>
                <Typography>Name:</Typography>
                <Typography>{detail.name}</Typography>
              </Grid>
              <Grid item>
                <Typography>Customer:</Typography>
                <Typography>{detail.customer?.name ?? "—"}</Typography>
              </Grid>
              <Grid item>
                <Typography>Sample Type:</Typography>
                <Typography>{detail.sampleType}</Typography>
              </Grid>
            </Grid>
          </Grid>

          <Grid item xs={12} sm={6}>
            <Typography variant="h6">Dates &amp; Status</Typography>
            <Grid container spacing={2}>
              <Grid item>
                <Typography>Collection Date:</Typography>
                <Typography>{detail.collectionDate}</Typography>
              </Grid>
              <Grid item>
                <Typography>Received Date:</Typography>
                <Typography>{detail.receivedDate}</Typography>
              </Grid>
              <Grid item>
                <Typography>Priority:</Typography>
                <Typography color={detail.priority.toLowerCase() as any}>
                  {detail.priority}
                </Typography>
              </Grid>
              <Grid item>
                <Typography>Status:</Typography>
                <Chip
                  label={detail.status}
                  color={
                    detail.status === "APPROVED"
                      ? "primary"
                      : detail.status === "REPORT_GENERATED"
                      ? "secondary"
                      : "default"
                  }
                />
              </Grid>
            </Grid>
          </Grid>
        </Grid>

        <Divider />

        <Typography variant="h6">Tests ({detail.tests.length})</Typography>
        {detail.tests.length === 0 ? (
          <Typography>No tests assigned</Typography>
        ) : (
          <Box sx={{ maxHeight: 400, overflow: "auto" }}>
            {detail.tests.map((test) => (
              <Box key={test.id} sx={{ border: "1px solid #e0e0e0", borderRadius: 1, p: 2, my: 1 }}>
                <Typography variant="subtitle_6">
                  {test.snapshotCode} — {test.snapshotName}
                  {test.analyst?.fullName && <span />}
                  {<span color="text.secondary">v{test.version}</span>}
                  {<span color="text.secondia">{test.status}</span>}
                </Typography>
                {test.result && (
                  <Box p={1}>
                    <Typography>Result:</Typography>
                    {test.result.observations && <Typography>{test.result.observations}</Typography>}
                    {test.result.values.length > 0 && (
                      <Box sx={{ mt: 1 }}>
                        {test.result.values.map((v) => (
                          <Box key={v.id} sx={{ display: "flex", gap: 1, my: 0.5 }}>
                            <Typography width={120}>{v.parameterName}</Typography>
                            <Typography>
                              {v.dataType === "NUMERIC"
                                ? v.valueNumeric !== null
                                  ? `${v.valueNumeric}${v.unit ?? ""}`
                                  : "—"
                                : v.valueText ?? "—"}
                            </Typography>
                          </Box>
                        ))}
                      </Box>
                    )}
                  </Box>
                )}
                {test.supersedesId && (
                  <Box p={1} sx={{ mt: 1, pl: 1, borderLeft: "2px solid #fafafa" }}>
                    <Typography caption color="text.secondary">
                      Retests superseding test {test.supersedesId}
                    </Typography>
                  </Box>
                )}
                {test.supersededAt && (
                  <Box p={1} sx={{ mt: 1, color: "text.secondary", fontSize: "0.75rem" }}>
                    Superseded {new Date(test.supersededAt).toLocaleDateString()}
                  </Box>
                )}
              </Box>
            ))}
          </Box>
        )}

        <Divider />

        <Container maxWidth="lg">
          <Box sx={{ my: 4 }}>
            <Button
              variant="outlined"
              onClick={() => navigate(`/samples/${detail.id}/tests`)}
              sx={{ marginTop: 1 }}
            >
              Manage Tests
            </Button>
            {canEdit && (
              <Button
                variant="contained"
                color="primary"
                onClick={() => navigate(`/samples/${detail.id}/edit`)}
                sx={{ marginTop: 1 }}
              >
                Edit Sample
              </Button>
            )}
          </Box>
        </Container>
      </Paper>
    </Container>
  );
}