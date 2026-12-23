import type { Metadata } from "next";
import { CategoriesScreen } from "@/features/categories/categories-screen";

export const metadata: Metadata = { title: "Categories" };

export default function Page() {
  return <CategoriesScreen />;
}
