import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ConnectionProvider } from "@/components/ConnectionContext";
import { SwRegister } from "@/components/SwRegister";

export const metadata: Metadata = {
  title: "KITTY SALGADINHOS",
  description:
    "Sistema de gestão de vendas, fila de preparo, pagamentos e encomendas — KITTY SALGADINHOS.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "KITTY SALGADINHOS",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#FFD8BE",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-[#FAF8F5] text-[#1F242D] antialiased">
        <ConnectionProvider>
          <SwRegister />
          {children}
        </ConnectionProvider>
      </body>
    </html>
  );
}
