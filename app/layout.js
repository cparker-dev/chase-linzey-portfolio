import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "@fontsource-variable/manrope";
import "./globals.css";

// On Vercel this resolves social-share images against the live domain.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata = {
  metadataBase: new URL(site),
  title: "Chase Linzey — Landscape Designer",
  description:
    "Portfolio of Chase Linzey, a landscape designer in Orlando, Florida, pursuing licensure in landscape architecture and open to new opportunities. University of Arizona BLA.",
  openGraph: {
    title: "Chase Linzey — Landscape Designer",
    description: "Landscape design portfolio — Orlando, Florida.",
    images: ["/images/rio-rico-asla-1.jpg"],
  },
};

export const viewport = {
  themeColor: "#f6f4ef",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
