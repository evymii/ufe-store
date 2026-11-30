"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { adminApi } from "@/lib/api/endpoints";
import { ErrorState, PageHeader } from "./common";

/** Stock overview across products. Reservations/movements arrive with checkout (phase 6). */
export function InventoryPage() {
  const q = useQuery({
    queryKey: ["admin", "products", { inventory: true }],
    queryFn: () => adminApi.products({}),
  });
  const rows = q.data?.data.flatMap((p) => p.variants.map((v) => ({ p, v }))) ?? [];
  return (
    <>
      <PageHeader
        title="Inventory"
        description="Stock on hand per size. Edit stock on each product’s page."
      />
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-left text-xs text-neutral-500">
            <tr>
              <th className="px-4 py-2">Product</th>
              <th className="px-4 py-2">Size</th>
              <th className="px-4 py-2">SKU</th>
              <th className="px-4 py-2 text-right">Stock</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(({ p, v }) => (
              <tr
                key={v.id}
                className={
                  v.stock === 0 ? "bg-red-50/40" : v.stock < 10 ? "bg-amber-50/40" : undefined
                }
              >
                <td className="px-4 py-2">
                  <Link href={`/admin/products/${p.id}`} className="hover:underline">
                    {p.name}
                  </Link>
                </td>
                <td className="px-4 py-2">
                  {v.size}
                  {!v.active && <span className="ml-1 text-xs text-neutral-400">(inactive)</span>}
                </td>
                <td className="px-4 py-2 text-xs text-neutral-500">{v.sku}</td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {v.stock === 0 ? <span className="text-red-700">Out of stock</span> : v.stock}
                </td>
              </tr>
            ))}
            {q.data && rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-neutral-500">
                  No variants yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
