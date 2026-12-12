export const metadata = {
  title: 'Math Bot Test | bot.pratheek.app',
  description: 'Neon AI Gateway + Neon PostgreSQL test app',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0, background: '#0b0f19', color: '#f1f5f9' }}>
        {children}
      </body>
    </html>
  );
}