"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from "@mui/material";
import ScienceIcon from "@mui/icons-material/Science";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAuth } from "@/lib/auth-context";

const loginFormSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      router.replace("/");
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : "Unable to sign in. Please try again.",
      );
    }
  });

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Paper elevation={0} className="w-full max-w-md border border-slate-200 p-8">
        <Stack spacing={3}>
          <Box className="flex items-center gap-3">
            <ScienceIcon color="primary" fontSize="large" />
            <Box>
              <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                Sign in
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Laboratory sample management
              </Typography>
            </Box>
          </Box>

          {serverError ? <Alert severity="error">{serverError}</Alert> : null}

          <Box component="form" onSubmit={onSubmit} noValidate>
            <Stack spacing={2}>
              <TextField
                label="Email"
                type="email"
                autoComplete="username"
                autoFocus
                fullWidth
                error={Boolean(errors.email)}
                helperText={errors.email?.message}
                {...register("email")}
              />
              <TextField
                label="Password"
                type="password"
                autoComplete="current-password"
                fullWidth
                error={Boolean(errors.password)}
                helperText={errors.password?.message}
                {...register("password")}
              />
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Signing in…" : "Sign in"}
              </Button>
            </Stack>
          </Box>

          <Alert severity="info">
            Demo accounts: <code>admin@lims.demo</code>, <code>staff@lims.demo</code>,{" "}
            <code>analyst@lims.demo</code>, <code>reviewer@lims.demo</code> — password{" "}
            <code>LimsDemo!2026</code>.
          </Alert>

          <Typography variant="body2">
            <Link href="/">Back to home</Link>
          </Typography>
        </Stack>
      </Paper>
    </main>
  );
}
