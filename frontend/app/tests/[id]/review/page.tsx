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
  Select,
  MenuItem,
  Chip,
} from "@mui/material";
import { useNavigate, useParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiRequest } from "@/lib/api-client";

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
  parameterSnapshot: {
    name: string;
    unit: string | null;
    dataType: "NUMERIC" | "TEXT";
    minValue: string | null;
    maxValue: string | null;
    sortOrder: number;
  }[];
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

type ReviewDecision = "APPROVE" | "REJECT" | "CORRECTION";

export default function TestReviewPage() {
  const { status, user, role } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<TestSummary | null>(null);
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Only reviewers can access this page
  if (status !== "authenticated" || role !== "REVIEWER") {
    navigate("/");
    return null;
  }

  useEffect(() => {
    async function loadTest() {
      try {
        const response = await apiRequest<{ data: TestSummary }>(
          `/api/tests/${id}`,
        );
        setTest(response.data);
        setLoading(false);
      } catch (err: any) {
        setError(err.message ?? "Failed to load test");
        setLoading(false);
      }
    }
    loadTest();
  }, [status, user, role, id]);

  if (status === "loading") {
    return (
      <Box p={2} textAlign="center">
        <Skeleton variant="paragraph" height={8} width="100%" />
      </Box>
    );
  }

  if (!id || !test) {
    return <Box>Test ID required</Box>;
  }

  if (test.status === "APPROVED" || test.status === "REJECTED") {
    return (
      <Box p={4} textAlign="center">
        <Alert severity="info">
          Test {test.snapshotCode} is already {test.status.toLowerCase()}.
        </Alert>
        <Button
          variant="outlined"
          onClick={() => navigate("/tests")}
        >
          Back to Tests
        </Button>
      </Box>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const response = await apiRequest<{ data: { id: number } }>(
        `/api/tests/${id}/review`,
        {
          method: "POST",
          body: JSON.stringify({
            decision,
            message,
          }),
        },
      );
      setMessage(`Test ${decision.toLowerCase()}ed successfully`);
      // Reset decision after a moment
      setDecision(null);
    } catch (err: any) {
      setError(err.message ?? "Failed to process review");
    }
  };

  return (
    <Container maxWidth="lg">
      <Box sx={{ my: 4 }}>
        <Typography variant="h4" component="h2">
          Review Test — {test.snapshotCode}
        </Typography>
        {message && (
          <Alert severity="success">{message}</Alert>
        )}
      </Box>

      {loading ? (
        <Box p={2} textAlign="center">
          <Skeleton variant="paragraph" height={40} width="100%" />
        </Box>
      ) : (
        <Paper sx={{ p: 3 }}>
          <form onSubmit={handleSubmit} noValidate>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <Typography variant="h6">Test Status</Typography>
                <Chip
                  label={test.status}
                  color={
                    test.status === "APPROVED"
                      ? "primary"
                      : test.status === "REJECTED"
                      ? "error"
                      : "default"
                  }
                />
              </Grid>

              <Grid item xs={12}>
                <Typography variant="h6">Analyst</Typography>
                <Typography>{test.analyst?.fullName ?? "—"}</Typography>
              </Grid>

              <Grid item xs={12}>
                <Typography variant="h6">Decision</Typography>
                <Select
                  fullWidth
                  value={decision ?? ""}
                  onChange={(e: any) => setDecision(e.target.value as ReviewDecision)}
                >
                  <MenuItem value="">
                    <em>Select decision</em>
                  </MenuItem>
                  <MenuItem value="APPROVE">APPROVE</MenuItem>
                  <MenuItem value="REJECT">REJECT</MenuItem>
                  <MenuItem value="CORRECTION">CORRECTION_REQUESTED</MenuItem>
                </Select>
              </Grid>

              <Grid item xs={12}>
                <Typography variant="h6">Message</Typography>
                <TextField
                  fullWidth
                  multiline
                  rows={3}
                  value={message ?? ""}
                  onChange={(e) =>
                    setMessage(e.target.value)
                  }
                  placeholder="Enter reason for decision..."
                />
              </Grid>

              <Grid item xs={12} sx={{ pt: 2 }}>
                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  disabled={!decision}
                >
                  {decision === "APPROVE"
                    ? "Approve"
                    : decision === "REJECT"
                    ? "Reject"
                    : "Send for Correction"}
                </Button>
                <Button
                  variant="outlined"
                  onClick={() => navigate("/tests")}
                  sx={{ ml: 1 }}
                >
                  Cancel
                </Button>
              </Grid>
            </Grid>
          </form>
        </Paper>
      )}
    </Container>
  );
}