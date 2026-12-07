import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

/**
 * Figma "01 Components" › Button. Type → variant: Primary = default, Secondary = outline,
 * Ghost = ghost, Inverse = inverse (white on dark bands). Size L = lg (52), M = default (40);
 * sm/xs are compact sizes for dense tool UI (editor, admin).
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border bg-clip-padding whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/40 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "border-transparent bg-brand text-fg-inverse hover:bg-brand-hover",
        outline:
          "border-line-strong bg-surface text-fg hover:bg-canvas aria-expanded:bg-canvas aria-pressed:border-fg",
        secondary: "border-transparent bg-brand-tint text-fg hover:bg-brand-tint/70",
        ghost: "border-transparent text-fg hover:bg-canvas aria-expanded:bg-canvas",
        inverse: "border-transparent bg-surface text-fg hover:bg-brand-tint",
        destructive:
          "border-transparent bg-danger/10 text-danger hover:bg-danger/20 focus-visible:ring-danger/20",
        link: "border-transparent text-fg-brand underline-offset-4 hover:underline",
      },
      size: {
        default: "type-label-m h-10 gap-2 px-4",
        lg: "type-label-l h-13 gap-2 px-6 max-lg:h-11 max-lg:px-5",
        sm: "type-label-m h-8 gap-1.5 px-3 [&_svg:not([class*='size-'])]:size-3.5",
        xs: "h-6 gap-1 px-2 text-xs font-medium [&_svg:not([class*='size-'])]:size-3",
        icon: "size-10",
        "icon-lg": "size-13 max-lg:size-11",
        "icon-sm": "size-8",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
