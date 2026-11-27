import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CareerPilot — Autonomous Career Agent',
  description:
    'AI-powered career agent: resume analysis, semantic job scouting, skill gap matrix, learning roadmap, voice mock interviews, and human-in-the-loop auto-apply.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-[#F8FAFC]">
      <head>
        <meta name="color-scheme" content="light only" />
      </head>
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased selection:bg-indigo-100 selection:text-[#0F172A]">
        {children}
      </body>
    </html>
  );
}
