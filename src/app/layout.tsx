import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "❤️",
  description: "Rana için...",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/assets/music.mp3" as="audio" type="audio/mpeg" />
      </head>
      <body style={{ position: 'relative' }}>
        {children}
        
        {/* Secret Console Message */}
        <script dangerouslySetInnerHTML={{
          __html: `
            console.log("%cHey! Bu site senin için sevgiyle yapıldı. ❤️", "color: #f472b6; font-size: 20px; font-weight: bold; font-family: sans-serif;");
            console.log("%cSeninle dizi izlemek dünyanın en güzel şeyi. ✨", "color: #94a3b8; font-size: 14px;");
          `
        }} />
      </body>
    </html>
  );
}
