"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FlaskConical } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { useAuth } from "@/lib/auth-context";
import { errorMessage } from "@/lib/format";

const loginFormSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { status, login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated") {
      router.replace("/");
    }
  }, [status, router]);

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
      setServerError(errorMessage(error, "Unable to sign in. Please try again."));
    }
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-primary/10 p-6">
      <Card className="w-full max-w-md border-border/80 shadow-2xl">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <FlaskConical className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-xl">Sign in to LIMS</CardTitle>
              <CardDescription>Laboratory sample management</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {serverError ? (
            <Alert variant="destructive">{serverError}</Alert>
          ) : null}

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                autoFocus
                placeholder="you@lab.example"
                {...register("email")}
              />
              {errors.email ? (
                <p className="text-xs text-red-400">{errors.email.message}</p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                {...register("password")}
              />
              {errors.password ? (
                <p className="text-xs text-red-400">{errors.password.message}</p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <Alert variant="info" className="text-xs leading-relaxed">
            <p className="mb-1 font-medium">Demo accounts</p>
            <div className="grid gap-1 font-mono">
              <span>admin@lims.demo</span>
              <span>staff@lims.demo</span>
              <span>analyst@lims.demo</span>
              <span>reviewer@lims.demo</span>
            </div>
            <p className="mt-1">
              Password: <span className="font-mono">LimsDemo!2026</span>
            </p>
          </Alert>
        </CardContent>
      </Card>
    </main>
  );
}
