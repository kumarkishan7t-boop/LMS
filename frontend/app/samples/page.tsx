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
} from "@mui/material";
import { useNavigate } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiRequest } from "@/lib/api-client";

type SampleSummary = {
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
  status: "REGISTERED" | "TESTS_ASSIGNED" | "IN_TESTING" | "UNDER_REVIEW" | "APPROVED" | "REPORT_GENERATED";
  version: number;
  registeredAt: string;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: number; fullName: string };
};

export default function SamplesPage() {
  const { status, user } = useAuth();
  const navigate = useNavigate();

  const [samples, setSamples] = useState<SampleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadSamples() {
      if (status !== "authenticated" || !user) return;
      try {
        const response = await apiRequest<{ data: SampleSummary[] }>("/api/samples");
        setSamples(response.data);
        setLoading(false);
      } catch (err: any) {
        setError(err.message ?? "Failed to load samples");
        setLoading(false);
      }
    }
    loadSamples();
  }, [status, user]);

  const handleRegister = () => {
    navigate("/samples/register");
  };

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
          Samples
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        <Button variant="outlined" onClick={handleRegister}>
          Register Sample
        </Button>
      </Box>

      {loading ? (
        <Box p={2} textAlign="center">
          <Skeleton variant="paragraph" height={40} width="100%" />
        </Box>
      ) : samples.length === 0 ? (
        <Box p={4} textAlign="center">
          No samples found. Register a new sample above.
        </Box>
      ) : (
        <Box>
          <Table size="small" aria-label="samples table">
            <TableHead>
              <TableRow>
                <TableRow cellul="Code" />
                <TableRow cellul="Name" />
                <TableRow cellul="Customer" />
                <TableRow cellul="Status" />
                <TableRow cellul="Priority" />
                <TableRow cellul="Actions" />
              </TableRow>
            </TableHead>
            {samples.map((sample) => (
              <TableRow key={sample.id} sx={{ borderBottom: "1px solid #e0e0e0" }}>
                <TableRow cellul={sample.code} />
                <TableRow cellul={sample.name} />
                <TableRow cellul={sample.customer?.name ?? "—"} />
                <TableRow cellul={<Chip label={sample.status} sx={{ my: 0 }} />} />
                <TableRow cellul={<Chip color={sample.priority.toLowerCase() as any} sx={{ my: 0 }} label={sample.priority} />} />
                <TableRow cellul>
                  <Button
                    variant="text"
                    component="a"
                    href={`/samples/${sample.id}`}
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