import type { Metadata } from "next";

/** صفحة الأدمن — لا تُفهرس في محركات البحث إطلاقاً */
export const metadata: Metadata = {
  title: "لوحة الأدمن",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
