"use client";

import { Component, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { Box } from "lucide-react";
import { t } from "@/i18n";

export type Unavailable = "unsupported" | "error";

let webglSupported: boolean | undefined;

/** Probes once whether this browser can create a WebGL context (it can be disabled or blocked). */
function detectWebGL(): boolean {
  if (webglSupported !== undefined) return webglSupported;
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") ?? probe.getContext("webgl");
    webglSupported = gl !== null;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webglSupported = false;
  }
  return webglSupported;
}

const subscribeNever = () => () => {};

/** Hydration-safe: the server assumes support, the client reports the real answer. */
export function useWebGLSupport(): boolean {
  return useSyncExternalStore(subscribeNever, detectWebGL, () => true);
}

class SceneErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("3D view failed", error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function ThreeDUnavailable({ reason }: { reason: Unavailable }) {
  return (
    <div
      role="status"
      className="flex size-full flex-col items-center justify-center gap-3 bg-canvas p-6 text-center"
    >
      <Box className="size-8 text-fg-tertiary" aria-hidden />
      <p className="type-body-s max-w-xs text-fg-secondary">{t.three[reason]}</p>
    </div>
  );
}

type Canvas3DProps = ComponentProps<typeof Canvas> & {
  /** Rendered instead of the scene when WebGL is unavailable or the scene throws. */
  fallback?: (reason: Unavailable) => ReactNode;
};

/** Drop-in replacement for R3F's `<Canvas>` that never takes the page down with it. */
export function Canvas3D({ fallback, ...props }: Canvas3DProps) {
  const supported = useWebGLSupport();
  const render = fallback ?? ((reason: Unavailable) => <ThreeDUnavailable reason={reason} />);
  if (!supported) return render("unsupported");
  return (
    <SceneErrorBoundary fallback={render("error")}>
      <Canvas {...props} />
    </SceneErrorBoundary>
  );
}
