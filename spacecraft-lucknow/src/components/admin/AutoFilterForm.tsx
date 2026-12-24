"use client";

import Form from "next/form";
import { useRef } from "react";

/** Filter form that applies itself: selects submit on change, the search box after a short pause. */
export function AutoFilterForm({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const submit = () => ref.current?.requestSubmit();

  return (
    <Form
      ref={ref}
      action="/admin/products"
      replace
      scroll={false}
      className={className}
      onChange={(e) => {
        const el = e.target as unknown as HTMLInputElement | HTMLSelectElement;
        clearTimeout(timer.current);
        if (el.tagName === "SELECT") {
          // A new category has its own subcategories, so drop the old pick.
          if (el.name === "category" && ref.current) {
            const sub = ref.current.elements.namedItem("sub") as HTMLSelectElement | null;
            if (sub) sub.value = "";
          }
          submit();
        } else {
          timer.current = setTimeout(submit, 400);
        }
      }}
    >
      {children}
    </Form>
  );
}
