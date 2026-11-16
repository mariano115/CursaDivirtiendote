// @ts-check

/**
 * Site configuration that is not part of any course.
 *
 * NEXT_PUBLIC_REINO_VERIFY_CLI: command of the verifier CLI shown in practice missions. The web
 * app only appends `verify <missionId> --course <courseId> --setting key=value` to it
 * (docs/f2-integration-contract.md). Override it to point learners at another binary.
 */
const verifyCli = process.env.NEXT_PUBLIC_REINO_VERIFY_CLI ?? 'npx aws-quest';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: the site is plain files, with no server (see docs/adr/0008).
  output: 'export',
  // `/claim/index.html` instead of `/claim.html`: works on any static file server.
  trailingSlash: true,
  reactStrictMode: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_REINO_VERIFY_CLI: verifyCli },
};

export default nextConfig;
