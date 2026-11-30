"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authApi } from "@/lib/api/endpoints";
import { sessionKey } from "@/hooks/use-session";

/** Staff sign-in. Not linked from the storefront — reached by visiting /admin directly. */
export function AdminLoginPage() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const login = useMutation({
    mutationFn: () => authApi.adminLogin({ username, password }),
    onSuccess: (user) => {
      qc.setQueryData(sessionKey, user);
      const next = params.get("next");
      // Only follow same-site admin paths.
      router.replace(
        next && /^\/admin(\/|$)/.test(next) && !next.startsWith("/admin/login") ? next : "/admin",
      );
    },
  });

  return (
    <div className="grid min-h-dvh place-items-center bg-neutral-50 p-4">
      <form
        className="w-full max-w-sm space-y-5 rounded-2xl border bg-white p-6 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (!login.isPending && username.trim() && password) login.mutate();
        }}
      >
        <div className="space-y-1">
          <div className="grid size-9 place-items-center rounded-full bg-neutral-900 text-white">
            <Lock className="size-4" />
          </div>
          <h1 className="pt-2 text-xl font-semibold">Admin sign in</h1>
          <p className="text-sm text-neutral-500">Store staff only.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="admin-username">Username</Label>
          <Input
            id="admin-username"
            autoComplete="username"
            autoCapitalize="none"
            autoFocus
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="admin-password">Password</Label>
          <Input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {login.isError && (
          <p role="alert" className="text-sm text-red-600">
            {(login.error as Error).message}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={login.isPending}>
          {login.isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </div>
  );
}
