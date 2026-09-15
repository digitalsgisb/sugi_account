import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Account Digital | Sugihara Grand Industries",
  description: "The Sugihara Accounts department workspace for preparing official invoice documents.",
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
    <html lang="en-MY">
      <body className="antialiased">{children}</body>
    </html>
  );
}
