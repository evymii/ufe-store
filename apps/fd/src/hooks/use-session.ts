"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LoginInput, RegisterInput, UserDto } from "@ums/shared";
import { authApi } from "@/lib/api/endpoints";

export const sessionKey = ["session"] as const;

/** Current user, or null when signed out. */
export function useSession() {
  return useQuery<UserDto | null>({
    queryKey: sessionKey,
    queryFn: () => authApi.me(),
    staleTime: 60_000,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => authApi.login(input),
    onSuccess: (user) => qc.setQueryData(sessionKey, user),
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => authApi.register(input),
    onSuccess: (user) => qc.setQueryData(sessionKey, user),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => authApi.logout(),
    onSuccess: () => {
      qc.setQueryData(sessionKey, null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
    },
  });
}

export const isAdmin = (user: UserDto | null | undefined) =>
  user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
