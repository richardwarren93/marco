"use client";

import { useRouter } from "next/navigation";
import QuickCreateSheet from "@/components/layout/QuickCreateSheet";

// Deep-link fallback for /create — renders the exact same instant QuickCreateSheet.
export default function CreatePage() {
  const router = useRouter();
  return <QuickCreateSheet onClose={() => (window.history.length > 1 ? router.back() : router.push("/kitchen"))} />;
}
