import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Aitrina — The Autonomous Career Agent',
  description:
    'Aitrina: AI-powered autonomous career agent for resume analysis, semantic job scouting, skill gap matrix, learning roadmap, voice mock interviews, and human-in-the-loop auto-apply.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-[#FDFBF9]">
      <head>
        <meta name="color-scheme" content="light only" />
      </head>
      <body className="min-h-screen bg-[#FDFBF9] text-[#1F1218] antialiased selection:bg-[#FBF2E8] selection:text-[#5A002C]">
        {children}
      </body>
    </html>
  );
}
