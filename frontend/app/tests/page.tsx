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

export default function TestsPage() {
  const { status, user } = useAuth();
  const navigate = useNavigate();

  const [tests, setTests] = useState<TestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadTests() {
      if (status !== "authenticated" || !user) return;
      try {
        const response = await apiRequest<{ data: TestSummary[] }>("/api/tests");
        setTests(response.data);
        setLoading(false);
      } catch (err: any) {
        setError(err.message ?? "Failed to load tests");
        setLoading(false);
      }
    }
    loadTests();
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
          Tests
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
      </Box>

      {loading ? (
        <Box p={2} textAlign="center">
          <Skeleton variant="paragraph" height={40} width="100%" />
        </Box>
      ) : tests.length === 0 ? (
        <Box p={4} textAlign="center">
          No tests found.
        </Box>
      ) : (
        <Box>
          <Table size="small" aria-label="tests table">
            <TableHead>
              <TableRow>
                <TableRow cellul="Code" />
                <TableRow cellul="Name" />
                <TableRow cellul="Status" />
                <TableRow cellul="Version" />
                <TableRow cellul="Actions" />
              </TableRow>
            </TableHead>
            {tests.map((test) => (
              <TableRow key={test.id} sx={{ borderBottom: "1px solid #e0e0e0" }}>
                <TableRow cellul={test.snapshotCode} />
                <TableRow cellul={test.snapshotName} />
                <TableRow cellul={<Chip label={test.status} sx={{ my: 0 }} />} />
                <TableRow cellul={test.version} />
                <TableRow cellul>
                  <Button
                    variant="text"
                    component="a"
                    href={`/tests/${test.id}`}
                    sx={{ textDecoration: "none" }}
                  >
                    Detail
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