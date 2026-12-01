import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Property metadata must be in the first HTML head for sharing, crawling and
  // browsers. Waiting for the same public D1 read avoids streamed-meta races.
  htmlLimitedBots: /.*/,
};

export default nextConfig;
