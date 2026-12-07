"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { designsApi } from "@/lib/api/endpoints";
import { useSession } from "@/hooks/use-session";

export function AccountPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const session = useSession();
  const designs = useQuery({
    queryKey: ["designs"],
    queryFn: designsApi.list,
    enabled: !!session.data,
  });
  const remove = useMutation({
    mutationFn: designsApi.remove,
    onSuccess: () => {
      toast.success("Design deleted");
      void qc.invalidateQueries({ queryKey: ["designs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    if (session.data === null) router.replace("/login?next=/account");
  }, [session.data, router]);

  if (!session.data)
    return (
      <div className="mx-auto max-w-5xl px-6 py-12 max-lg:px-4 max-lg:py-6">
        <Skeleton className="h-10 w-64" />
      </div>
    );

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-12 max-lg:space-y-6 max-lg:py-6 sm:px-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Hi, {session.data.name}</h1>
        <p className="text-sm text-neutral-500">{session.data.email}</p>
      </div>
      <section className="space-y-4">
        <h2 className="text-lg font-medium">Saved designs</h2>
        {designs.isLoading && <Skeleton className="h-24 w-full" />}
        {designs.isError && (
          <p className="text-sm text-red-600">{(designs.error as Error).message}</p>
        )}
        {designs.data?.length === 0 && (
          <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-neutral-500">
            No saved designs yet.{" "}
            <Link href="/shop" className="font-medium text-neutral-900 underline">
              Start designing
            </Link>
          </div>
        )}
        <ul className="divide-y rounded-2xl border">
          {designs.data?.map((d) => (
            <li key={d.id} className="flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{d.name}</p>
                <p className="text-xs text-neutral-500">
                  {d.product.name} · v{d.version} · updated {new Date(d.updatedAt).toLocaleString()}
                </p>
              </div>
              <Link
                href={`/editor/${d.product.slug}?design=${d.id}`}
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                <Pencil /> Edit
              </Link>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Delete ${d.name}`}
                disabled={remove.isPending}
                onClick={() => confirm(`Delete “${d.name}”?`) && remove.mutate(d.id)}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-medium">Orders</h2>
        <p className="text-sm text-neutral-500">
          Check any order with its number and email from your confirmation page.
        </p>
      </section>
    </div>
  );
}
