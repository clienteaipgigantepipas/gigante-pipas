/** @type {import('next').NextConfig} */
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333';
const { hostname, protocol } = new URL(api);

export default {
  images: {
    remotePatterns: [{ protocol: protocol.replace(':', ''), hostname }],
  },
};
