import type { Metadata } from "next";

/** صفحة دخول المستخدمين — لا تُفهرس في محركات البحث */
export const metadata: Metadata = {
  title: "الدخول",
  robots: { index: false, follow: false, nocache: true },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
