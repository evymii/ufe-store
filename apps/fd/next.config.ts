import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The shared workspace package ships TypeScript source.
  transpilePackages: ["@ums/shared"],
  // Browser errors still reach the terminal; library deprecation warnings (THREE.Clock from
  // @react-three/fiber) would repeat on every page load.
  logging: { browserToTerminal: "error" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
