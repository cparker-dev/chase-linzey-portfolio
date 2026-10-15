export const metadata = {
  title: "Chase Linzey — Landscape Designer & Landscape Architecture",
  description: "Portfolio of Chase Linzey, a landscape designer at Innovations Design Group in Orlando, Florida, and University of Arizona Bachelor of Landscape Architecture graduate.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
