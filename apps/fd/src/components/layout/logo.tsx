import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/**
 * Wordmark from Figma "01 Components" (Logo). The design marks it as a placeholder until the
 * official UFE logo file is supplied; swap the contents here when it arrives.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap", className)}>
      <span className="type-display-s text-fg-brand">{t.brand.mark}</span>
      <span className="type-label-s text-fg-secondary">{t.brand.word}</span>
    </span>
  );
}
