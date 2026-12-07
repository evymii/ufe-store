"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/api/endpoints";
import { EmptyState, ErrorState, PageHeader, StatusBadge } from "./common";

export function CustomizationIndexPage() {
  const q = useQuery({ queryKey: ["admin", "products", {}], queryFn: () => adminApi.products({}) });
  return (
    <>
      <PageHeader
        title="Customisation"
        description="Choose a product to configure its model, zones, placement regions, library assignments and limits."
      />
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.data.length === 0 && <EmptyState>Create a product first.</EmptyState>}
      <div className="grid gap-3 sm:grid-cols-2">
        {q.data?.data.map((p) => (
          <Link
            key={p.id}
            href={`/admin/products/${p.id}/customize`}
            className="rounded-lg border border-line bg-surface p-4 transition hover:border-line-strong"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{p.name}</span>
              <StatusBadge status={p.status} />
            </div>
            <p className="mt-1 text-xs text-fg-secondary">
              {p.publishedConfigVersion
                ? `Configuration v${p.publishedConfigVersion} live`
                : "No published configuration"}
            </p>
          </Link>
        ))}
      </div>
    </>
  );
}

export function CustomersPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const q = useQuery({
    queryKey: ["admin", "customers", page, search],
    queryFn: () => adminApi.customers(page, search || undefined),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="Customers" description="Registered customer accounts." />
      <Input
        aria-label="Search customers"
        placeholder="Search by name or email"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
        className="mb-4 w-72"
      />
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.data.length === 0 && <EmptyState>No customers found.</EmptyState>}
      {!!q.data?.data.length && (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-canvas text-left text-xs text-fg-secondary">
              <tr>
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Designs</th>
                <th className="px-4 py-2">Orders</th>
                <th className="px-4 py-2">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {q.data.data.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-2">{c.name}</td>
                  <td className="px-4 py-2 text-fg-secondary">{c.email}</td>
                  <td className="px-4 py-2 tabular-nums">{c.designCount}</td>
                  <td className="px-4 py-2 tabular-nums">{c.orderCount}</td>
                  <td className="px-4 py-2 text-xs text-fg-secondary">
                    {new Date(c.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} totalPages={q.data?.meta.totalPages ?? 1} onPage={setPage} />
    </>
  );
}

export function AuditPage() {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["admin", "audit", page],
    queryFn: () => adminApi.auditLogs(page),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="Audit log" description="Every administrative change, newest first." />
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-canvas text-left text-xs text-fg-secondary">
            <tr>
              <th className="px-4 py-2">When</th>
              <th className="px-4 py-2">Actor</th>
              <th className="px-4 py-2">Action</th>
              <th className="px-4 py-2">Entity</th>
              <th className="px-4 py-2">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y align-top">
            {q.data?.data.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-2 text-xs whitespace-nowrap text-fg-secondary">
                  {new Date(a.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-2 text-xs">{a.actor?.email ?? "system"}</td>
                <td className="px-4 py-2">
                  <code className="rounded bg-canvas px-1.5 py-0.5 text-xs">{a.action}</code>
                </td>
                <td className="px-4 py-2 text-xs text-fg-secondary">
                  {a.entityType}
                  <div className="text-fg-tertiary">{a.entityId}</div>
                </td>
                <td className="max-w-sm px-4 py-2">
                  <pre className="max-h-24 overflow-auto text-[11px] whitespace-pre-wrap text-fg-secondary">
                    {a.metadata ? JSON.stringify(a.metadata) : ""}
                  </pre>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} totalPages={q.data?.meta.totalPages ?? 1} onPage={setPage} />
    </>
  );
}

export function Pager({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-end gap-2 text-sm">
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span className="text-fg-secondary">
        {page} / {totalPages}
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}
