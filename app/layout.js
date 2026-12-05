import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata = {
  title: "Chase Linzey — Landscape Designer",
  description:
    "Portfolio of Chase Linzey, a landscape designer at Innovations Design Group in Orlando, Florida, pursuing licensure in landscape architecture. University of Arizona BLA.",
  openGraph: {
    title: "Chase Linzey — Landscape Designer",
    description: "Landscape design portfolio — Orlando, Florida.",
    images: ["/images/rio-rico-asla-1.jpg"],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
