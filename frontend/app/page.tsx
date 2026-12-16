"use client";

import { Alert, Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import ScienceIcon from "@mui/icons-material/Science";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/lib/auth-context";

export default function Home() {
  const { status, user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Paper elevation={0} className="w-full max-w-2xl border border-slate-200 p-8">
        <Stack spacing={3}>
          <Box className="flex items-center gap-3">
            <ScienceIcon color="primary" fontSize="large" />
            <Typography variant="h4" component="h1">
              Laboratory Sample Management
            </Typography>
          </Box>
          <Typography color="text.secondary">
            Register samples, assign tests, enter and review results, and issue
            controlled PDF reports.
          </Typography>

          {status === "loading" ? (
            <Alert severity="info">Checking your session…</Alert>
          ) : status === "authenticated" && user ? (
            <Stack spacing={2} sx={{ alignItems: "flex-start" }}>
              <Alert severity="success" className="w-full">
                Signed in as <strong>{user.fullName}</strong> ({user.email})
              </Alert>
              <Chip label={`Role: ${user.role}`} color="primary" variant="outlined" />
              <Button
                variant="outlined"
                onClick={handleLogout}
                disabled={signingOut}
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </Button>
            </Stack>
          ) : (
            <Box>
              <Button component={Link} href="/login" variant="contained" size="large">
                Sign in
              </Button>
            </Box>
          )}
        </Stack>
      </Paper>
    </main>
  );
}
