import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "La Vie de Laufey | Hotel dengan cerita",
    template: "%s | La Vie de Laufey",
  },
  description:
    "Temukan pengalaman menginap klasik-modern yang hangat dan elegan di La Vie de Laufey.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
