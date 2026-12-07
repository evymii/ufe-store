"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight, Search, X } from "lucide-react";
import { formatMoney } from "@ums/shared";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { storeApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { ProductImage } from "@/features/products/product-card";

const S = t.search;
const DEBOUNCE_MS = 250;
const RESULTS = 6;

/** Typing in a field or editable element: "/" is text there, not the search shortcut. */
const isTyping = (el: Element | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/**
 * The header's search: a panel with live product results as you type (name, photo, price) and
 * the categories before you do. Enter opens every result in the shop. Opens with "/" too.
 */
export function SearchButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || isTyping(document.activeElement))
        return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        aria-label={S.shortcut}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={className}
      >
        <Search className="size-5.5" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-4 flex max-h-[calc(100dvh-2rem)] translate-y-0 flex-col gap-0 overflow-hidden bg-surface p-0 sm:top-[12vh] sm:max-w-xl"
        >
          {/* Mounted only while open, so every opening starts with an empty field. */}
          {open && <SearchPanel onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function SearchPanel({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const categories = useQuery({ queryKey: ["categories"], queryFn: storeApi.categories });
  const results = useQuery({
    queryKey: ["search", q],
    queryFn: () => storeApi.products({ q, pageSize: RESULTS }),
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
  });

  const submit = () => {
    const query = text.trim();
    if (!query) return;
    onDone();
    router.push(routes.shop({ q: query }));
  };

  /** ↑/↓ move between the field and the results; Enter on the field searches the shop. */
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...(list.current?.querySelectorAll<HTMLElement>("[data-search-item]") ?? [])];
    if (!items.length) return;
    e.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? at + 1 : at - 1;
    if (next < 0) document.getElementById("store-search")?.focus();
    else items[Math.min(next, items.length - 1)]!.focus();
  };

  const rows = q ? (results.data?.data ?? []) : [];
  const total = results.data?.meta.total ?? 0;
  const stale = results.isPlaceholderData || text.trim() !== q;

  return (
    <div ref={list} onKeyDown={onKeyDown} className="flex min-h-0 flex-col">
      <DialogTitle className="sr-only">{S.title}</DialogTitle>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-center gap-3 border-b border-line px-4"
      >
        <Search className="size-5 shrink-0 text-fg-tertiary" aria-hidden />
        <input
          id="store-search"
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={S.placeholder}
          aria-label={S.title}
          autoComplete="off"
          enterKeyHint="search"
          className="type-body-l h-14 min-w-0 flex-1 bg-transparent text-fg outline-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          onClick={onDone}
          aria-label={S.close}
          className="grid size-9 shrink-0 place-items-center rounded-full text-fg-secondary transition-colors hover:bg-canvas hover:text-fg"
        >
          <X className="size-4.5" />
        </button>
      </form>

      <div className="min-h-0 overflow-y-auto p-2">
        {!q ? (
          <section className="flex flex-col gap-3 p-3">
            <h2 className="type-label-s text-fg-tertiary uppercase">{S.categories}</h2>
            <div className="flex flex-wrap gap-2">
              {[{ slug: "", name: t.common.allProducts }, ...(categories.data ?? [])].map((c) => (
                <Link
                  key={c.slug || "all"}
                  data-search-item
                  href={routes.shop({ category: c.slug || undefined })}
                  onClick={onDone}
                  className="type-label-m h-9 rounded-full border border-line-strong px-4 leading-9 text-fg transition-colors hover:border-fg focus-visible:border-fg"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          </section>
        ) : results.isError ? (
          <p className="type-body-s p-4 text-danger">{S.failed}</p>
        ) : results.data && rows.length === 0 && !stale ? (
          <p className="type-body-m p-4 text-fg-secondary">{S.none(q)}</p>
        ) : (
          <section aria-busy={stale} className={cn("transition-opacity", stale && "opacity-60")}>
            <h2 className="type-label-s px-3 pt-2 pb-1 text-fg-tertiary uppercase">{S.results}</h2>
            <ul>
              {rows.map((p) => (
                <li key={p.id}>
                  <Link
                    data-search-item
                    href={routes.product(p.slug)}
                    onClick={onDone}
                    className="flex items-center gap-3 rounded-lg p-2 outline-none hover:bg-canvas focus-visible:bg-canvas"
                  >
                    <span className="size-14 shrink-0 overflow-hidden rounded-md bg-canvas">
                      <ProductImage product={p} className="[&_svg]:size-6" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="type-label-l truncate text-fg">{p.name}</span>
                      <span className="type-body-s truncate text-fg-secondary">
                        {p.category.name}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "type-label-m shrink-0 tabular-nums",
                        p.compareAtPrice !== null ? "text-danger" : "text-fg",
                      )}
                    >
                      {formatMoney(p.basePrice, p.currency)}
                    </span>
                  </Link>
                </li>
              ))}
              {!results.data &&
                Array.from({ length: 3 }, (_, i) => (
                  <li key={i} className="flex items-center gap-3 p-2" aria-hidden>
                    <span className="size-14 animate-pulse rounded-md bg-canvas" />
                    <span className="h-4 w-1/2 animate-pulse rounded-sm bg-canvas" />
                  </li>
                ))}
            </ul>
          </section>
        )}
      </div>

      {q && total > 0 && (
        <Link
          data-search-item
          href={routes.shop({ q })}
          onClick={onDone}
          className="type-label-m flex items-center justify-between border-t border-line px-5 py-4 text-fg-brand outline-none hover:bg-canvas focus-visible:bg-canvas"
        >
          {S.all(total)}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}
