import './globals.css'
import { Providers } from './providers'

export const metadata = {
  title: 'SecretShare — Secure Secret-Splitting Escrow',
  description: 'Split sensitive files into encrypted fragments using Shamir\'s Secret Sharing, distributed among trusted people.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark">
      <head>
        <script dangerouslySetInnerHTML={{__html:'window.addEventListener("error",function(e){if(e.error instanceof DOMException&&e.error.name==="DataCloneError"&&e.message&&e.message.includes("PerformanceServerTiming")){e.stopImmediatePropagation();e.preventDefault()}},true);'}} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
