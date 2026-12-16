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
  TextField,
  Chip,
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
};

type ValueEntry = {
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
};

type ResultForm = {
  observations: string;
  values: ValueEntry[];
};

export default function ResultEntryPage() {
  const { status, user } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<TestSummary | null>(null);
  const [result, setResult] = useState<ResultForm>({
    observations: "",
    values: [],
  });
  const [submitting, setSubmitting] = useState(false);

  // Initialize values from parameter snapshot
  useEffect(() => {
    async function loadTest() {
      if (status !== "authenticated" || !user || !id) return;
      try {
        const response = await apiRequest<{ data: TestSummary }>(
          `/api/tests/${id}`,
        );
        setTest(response.data);
        // Initialize values from parameter snapshot
        const initialValues = response.data.parameterSnapshot.map(
          (param): ValueEntry => ({
            id: 0,
            parameterName: param.name,
            unit: param.unit,
            dataType: param.dataType,
            minValue: param.minValue,
            maxValue: param.maxValue,
            valueText: "",
            valueNumeric: "",
            isOutOfSpec: false,
            sortOrder: param.sortOrder,
          }),
        );
        setResult({
          observations: "",
          values: initialValues,
        });
        setLoading(false);
      } catch (err: any) {
        setError(err.message ?? "Failed to load test");
        setLoading(false);
      }
    }
    loadTest();
  }, [status, user, id]);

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

  if (!id) {
    return <Box>Test ID required</Box>;
  }

  if (!test) {
    return (
      <Box p={4} textAlign="center">
        <Alert severity="info">Loading test detail...</Alert>
      </Box>
    );
  }

  // Check permissions: analyst can only edit their own tests, reviewer can edit any
  const canEdit =
    user.role === "REVIEWER" ||
    (user.role === "ANALYST" && test.analyst?.id === user.id);

  if (!canEdit) {
    return (
      <Box p={4} textAlign="center">
        <Alert severity="error">
          You don't have permission to enter results for this test.
        </Alert>
      </Box>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await apiRequest<{ data: { id: number } }>(
        "/api/results",
        {
          method: "POST",
          body: JSON.stringify(result),
        },
      );
      navigate(`/tests/${test.id}`);
    } catch (err: any) {
      setError(err.message ?? "Failed to enter result");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container maxWidth="lg">
      <Box sx={{ my: 4 }}>
        <Typography variant="h4" component="h2">
          Result Entry — {test.snapshotCode}
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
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
                <Typography variant="h6">Observations</Typography>
                <TextField
                  fullWidth
                  multiline
                  rows={3}
                  value={result.observations}
                  onChange={(e) =>
                    setResult({
                      ...result,
                      observations: e.target.value,
                    })
                  }
                />
              </Grid>

              {test.parameterSnapshot.map(param => (
                <Grid item xs={12} key={param.name}>
                  <Typography variant="subtitle_6" sx={{ marginBottom: 0.5 }}>
                    {param.name}
                  </Typography>
                  <Box sx={{ mt: 0.5 }}>
                    {param.dataType === "NUMERIC" ? (
                      <TextField
                        fullWidth
                        type="number"
                        step={0.1}
                        value={
                          result.values.find(v => v.parameterName === param.name)
                            ?.valueNumeric ?? ""
                        }
                        onChange={(e) =>
                          setResult({
                            ...result,
                            values: result.values.map(v =>
                              v.parameterName === param.name
                                ? { ...v, valueNumeric: e.target.value }
                                : v
                            ),
                          })
                        }
                        min={param.minValue ? Number(param.minValue) : undefined}
                        max={param.maxValue ? Number(param.maxValue) : undefined}
                        inputProps={{ min: param.minValue, max: param.maxValue }}
                      />
                    ) : (
                      <TextField
                        fullWidth
                        value={
                          result.values.find(v => v.parameterName === param.name)
                            ?.valueText ?? ""
                        }
                        onChange={(e) =>
                          setResult({
                            ...result,
                            values: result.values.map(v =>
                              v.parameterName === param.name
                                ? { ...v, valueText: e.target.value }
                                : v
                            ),
                          })
                        }
                      />
                    )}
                  </Box>
                  <Typography sx={{ color: "text.secondary", fontSize: "0.75rem" }}>
                    {param.unit ?? "—"}
                  </Typography>
                </Grid>
              ))}

              <Grid item xs={12} sx={{ pt: 2 }}>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={submitting}
                  sx={{ width: "100%" }}
                >
                  {submitting ? "Submitting..." : "Submit Result"}
                </Button>
              </Grid>
            </Grid>
          </form>
        </Paper>
      )}
    </Container>
  );
}