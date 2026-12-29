import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Memnora BlackBox", description: "A workspace for inspecting shared memory and AI decision records." };
export default function Layout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="en"><body>{children}</body></html>;
}
