import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Grants Demo - OpenFluid',
  description: 'ConditionalStream + StreamVault for milestone-gated grants',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="bg-gray-50">{children}</body>
    </html>
  )
}