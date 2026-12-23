import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 開発サーバーへ LAN 内の別端末（スマホ等）からアクセスできるようにする（next dev のみに作用）
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.local"],
};

export default nextConfig;
