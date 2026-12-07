import Image from "next/image";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import blueLogo from "../../../public/logo/bluelogo.png";
import whiteLogo from "../../../public/logo/whitelogo.png";

/**
 * The UFE STORE logo (`public/logo/`): blue on light backgrounds, white on dark ones. Set
 * `tone` to the background it sits on. The 5203 px source is served resized by next/image.
 * Height comes from `className` (default 24 px; the header matches its 22 px icons); the width
 * follows.
 */
export function Logo({
  tone = "light",
  className,
}: {
  tone?: "light" | "dark";
  className?: string;
}) {
  return (
    <Image
      src={tone === "dark" ? whiteLogo : blueLogo}
      alt={t.brand.name}
      // About 18 px tall at a 10:1 ratio; the browser picks the 2× size on dense screens.
      sizes="300px"
      loading="eager"
      className={cn("h-6 w-auto", className)}
    />
  );
}
