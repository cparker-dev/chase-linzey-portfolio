/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // 85 is used for the full-screen image viewer so board text stays crisp.
    qualities: [75, 85],
  },
};
module.exports = nextConfig;
