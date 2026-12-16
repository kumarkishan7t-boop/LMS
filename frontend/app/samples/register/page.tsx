"use client";

import { useState, useEffect } from "react";
import {
  Box,
  Container,
  Paper,
  Typography,
  Button,
  Alert,
  Skeleton,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Chip,
} from "@mui/material";
import { useNavigate } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiRequest } from "@/lib/api-client";

export default function SampleRegisterPage() {
  const { status, user } = useAuth();
  const navigate = useNavigate();

  if (status !== "authenticated" || user.role !== "LAB_STAFF") {
    navigate("/");
    return null;
  }

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sample, setSample] = useState({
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
    priority: "NORMAL" as "LOW" | "NORMAL" | "HIGH" | "URGENT",
    remarks: "",
  });

  useEffect(() => {
    setLoading(false);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const response = await apiRequest<{ data: { id: number } }>(
        "/api/samples",
        {
          method: "POST",
          body: JSON.stringify(sample),
        },
      );
      navigate(`/samples/${sample.id}`);
    } catch (err: any) {
      setError(err.message ?? "Failed to register sample");
    }
  };

  if (status === "loading") {
    return (
      <Box p={2} textAlign="center">
        <Skeleton variant="paragraph" height={40} width="100%" />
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
          Register Sample
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
      </Box>

      <Paper sx={{ p: 3 }}>
        <form onSubmit={handleSubmit} noValidate>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Typography>Sample Name</Typography>
              <TextField
                fullWidth
                required
                value={sample.name}
                onChange={(e) =>
                  setSample({ ...sample, name: e.target.value })
                }
              />
              <Box sx={{ mt: 0.5, color: "error" }}>
                * Required field
              </Box>
            </Grid>

            <Grid item xs={12}>
              <Typography>Description</Typography>
              <TextField
                fullWidth
                multiline
                rows={3}
                value={sample.description}
                onChange={(e) =>
                  setSample({ ...sample, description: e.target.value })
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Typography>Customer ID</Typography>
              <TextField
                fullWidth
                value={sample.customerId}
                onChange={(e) =>
                  setSample({ ...sample, customerId: e.target.value })
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Typography>Customer Sample Ref</Typography>
              <TextField
                fullWidth
                value={sample.customerSampleRef}
                onChange={(e) =>
                  setSample({ ...sample, customerSampleRef: e.target.value })
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Typography>Collection Date</Typography>
              <TextField
                fullWidth
                type="date"
                value={sample.collectionDate}
                onChange={(e) =>
                  setSample({ ...sample, collectionDate: e.target.value })
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Typography>Received Date</Typography>
              <TextField
                fullWidth
                type="date"
                value={sample.receivedDate}
                onChange={(e) =>
                  setSample({ ...sample, receivedDate: e.target.value })
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Typography>Sample Type</Typography>
              <TextField
                fullWidth
                value={sample.sampleType}
                onChange={(e) =>
                  setSample({ ...sample, sampleType: e.target.value })
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Typography>Quantity</Typography>
              <TextField
                fullWidth
                value={sample.quantity}
                onChange={(e) =>
                  setSample({ ...sample, quantity: e.target.value })
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Typography>Unit</Typography>
              <TextField
                fullWidth
                value={sample.unit}
                onChange={(e) =>
                  setSample({ ...sample, unit: e.target.value })
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Typography>Condition</Typography>
              <TextField
                fullWidth
                value={sample.condition}
                onChange={(e) =>
                  setSample({ ...sample, condition: e.target.value })
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Typography>Priority</Typography>
              <Select
                fullWidth
                value={sample.priority}
                onChange={(e: any) =>
                  setSample({ ...sample, priority: e.target.value as any })
                }
              >
                <MenuItem value="LOW">LOW</MenuItem>
                <MenuItem value="NORMAL">NORMAL</MenuItem>
                <MenuItem value="HIGH">HIGH</MenuItem>
                <MenuItem value="URGENT">URGENT</MenuItem>
              </Select>
            </Grid>

            <Grid item xs={12}>
              <Typography>Remarks</Typography>
              <TextField
                fullWidth
                multiline
                rows={3}
                value={sample.remarks}
                onChange={(e) =>
                  setSample({ ...sample, remarks: e.target.value })
                }
              />
            </Grid>
          </Grid>

          <Button type="submit" variant="contained" sx={{ mt: 2, width: "100%" }}>
            Register Sample
          </Button>
        </form>
      </Paper>
    </Container>
  );
}