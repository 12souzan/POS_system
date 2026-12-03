/** @type {import('next').NextConfig} */
module.exports = {
  output: 'standalone',
  eslint: { ignoreDuringBuilds: true },
  // pg and bcryptjs run only on the server (inside src/app/api/**/route.ts)
  experimental: { serverComponentsExternalPackages: ['pg', 'bcryptjs'] },
};
