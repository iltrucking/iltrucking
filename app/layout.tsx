import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Illinois Trucking Association",
  description: "Events, advocacy, and membership for Illinois trucking.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
