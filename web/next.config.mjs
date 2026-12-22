/** @type {import('next').NextConfig} */
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333';
const { hostname, protocol } = new URL(api);

export default {
  // libera abrir o site de teste pelo celular na rede de casa (só vale no "npm run dev")
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*'],
  images: {
    remotePatterns: [{ protocol: protocol.replace(':', ''), hostname }],
  },
};
