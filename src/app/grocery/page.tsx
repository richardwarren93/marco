"use client";

import GroceryList from "@/components/grocery/GroceryList";
import PageHeader from "@/components/layout/PageHeader";
import KitchenSurface from "@/components/layout/KitchenSurface";

export default function GroceryPage() {
  return (
    <KitchenSurface>
      <PageHeader title="Groceries" subtitle="what to grab" avatar />
      <GroceryList />
    </KitchenSurface>
  );
}
