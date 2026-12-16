"use client";

import { useEffect, useState, useRef } from "react";
import {
  Box,
  Container,
  Paper,
  h6,
  Button,
  Alert,
  Skeleton,
  Chip,
  Grid,
  Divider,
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

type TestDetail = {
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
  sampleCode: string;
  sampleName: string;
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

export default function TestDetailPage() {
  const { status, user } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();

  const [detail, setDetail] = useState<TestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const resultRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    async function loadDetail() {
      if (status !== "authenticated" || !user || !id) return;
      try {
        const response = await apiRequest<{ data: TestDetail }>(
          `/api/tests/${id}`,
        );
        setDetail(response.data);
        setLoading(false);
      } catch (err: any) {
        setError(err.message ?? "Failed to load test detail");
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
    return <Box>Test ID required</Box>;
  }

  if (!detail) {
    return <Box p={4} textAlign="center"><Alert severity="info">Loading test detail...</Alert></Box>;
  }

  useEffect(() => {
    if (resultRef.current && detail.result) {
      const obs = detail.result.observations ?? "";
      const vals = detail.result.values
        ?.map((v) => {
          const val = v.dataType === "NUMERIC" && v.valueNumeric !== null
            ? v.valueNumeric + (v.unit ?? "")
            : v.valueText ?? "";
          return v.parameterName + ": " + val;
        })
        .join("; ");
      resultRef.current.innerHTML = obs + (vals ? "; " + vals : "");
    }
  }, [detail]);

  if (status === "loading") {
    return <Box p={2} textAlign="center"><Skeleton variant="paragraph" height={40} width="100%" /></Box>;
  }

  if (status === "authenticated" && !user) {
    navigate("/login");
    return null;
  }

  if (!id) {
    return <Box>Test ID required</Box>;
  }

  if (!detail) {
    return <Box p={4} textAlign="center"><Alert severity="info">Loading test detail...</Alert></Box>;
  }

  return (
    <Container maxWidth="lg">
      <Box>
        <h2>
          Test {detail.snapshotCode} — {detail.snapshotName}
        </h2>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      <Paper>
        <Grid container spacing={3}>
          <Grid item>
            <h6>Test Info</h6>
            <Grid container spacing={2}>
              <Grid item>
                <Typography component="code">
                  {detail.snapshotCode}
                </Typography>
              </Grid>
              <Grid item>
                <Typography>{detail.snapshotName}</Typography>
              </Grid>
              <Grid item>
                <Typography>{detail.snapshotMethod ?? "—"}</Typography>
              </Grid>
              <Grid item>
                <Typography>Version:{detail.version}</Typography>
              </Grid>
            </Grid>
          </Grid>

          <Grid item>
            <h6>Status</h6>
            <Grid container spacing={2}>
              <Grid item>
                <Chip
                  label={detail.status}
                  color={
                    detail.status === "APPROVED"
                      ? "primary"
                      : detail.status === "REJECTED"
                      ? "error"
                      : detail.status === "CORRECTION_REQUESTED"
                      ? "warning"
                      : "default"
                  }
                />
              </Grid>
              <Grid item>
                <Typography>
                  {detail.assignedBy?.fullName ?? "—"}
                </Typography>
              </Grid>
              <Grid item>
                <Typography>Assigned At:{detail.assignedAt}</Typography>
              </Grid>
              <Grid item>
                <Typography>Submitted At:{detail.submittedAt ?? "—"}</Typography>
              </Grid>
            </Grid>
          </Grid>
        </Grid>

        <Divider />

        <Box>
          <h6>Parameters ({detail.parameterSnapshot.length})</h6>
        </Box>
        {detail.parameterSnapshot.map((param) => (
          <Box>
            <span>
              {param.name}
            </span>
          </Box>
        ))}

        {detail.result && (
          <Divider />
          <Box>
            <h6>Result</h6>
            <span ref={resultRef} />
          </Box>
        )}

        {detail.supersedesId && (
          <Box>
            Retests superseding test {detail.supersedesId}
          </Box>
        )}

        {detail.supersededAt && (
          <Box>
            Superseded {new Date(detail.supersededAt).toLocaleDateString()}
          </Box>
        )}

        <Divider />

        <Container maxWidth="lg">
          <Box>
            {user.role === "REVIEWER" && (
              <Button
                variant="outlined"
                onClick={() => navigate(`/tests/${detail.id}/review`)}
              >
                Review
              </Button>
            )}
            {user.role === "ANALYST" && (
              <Button
                variant="contained"
                color="primary"
                onClick={() => navigate(`/tests/${detail.id}/edit`)}
              >
                Edit Test
              </Button>
            )}
            <Button
              variant="outlined"
              onClick={() => navigate(`/tests/${detail.id}/results`)}
            >
              Result Entry
            </Button>
          </Box>
        </Container>
      </Paper>
    </Container>
  );
}