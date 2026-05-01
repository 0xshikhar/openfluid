import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Payroll Demo | OpenFluid',
  description: 'OpenFluid payroll demo for DistributionPool-powered recurring payouts on Canton.',
}

export const viewport: Viewport = {
  themeColor: '#f8fcf9',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--of-canvas)] text-[var(--of-text)] antialiased">{children}</body>
    </html>
  )
}
