import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "En equipo · Nuestra oficina",
  description: "Turnos de aseo, notas e insumos para una oficina mejor.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased">{children}</body>
    </html>
  );
}
