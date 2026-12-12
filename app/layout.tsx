import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: "Pratheek's Bot — Pratheek Enterprises",
  description: "Pratheek's Bot by Pratheek Enterprises — Fast daily AI assistant.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: 0 }}>{children}</body>
    </html>
  );
}