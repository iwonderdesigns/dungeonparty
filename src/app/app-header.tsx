import Link from "next/link";
import type { ReactNode } from "react";

// One brand bar for every page. Pass a link when the page needs its own navigation guard.
export function AppHeader({
  brand = (
    <Link href="/" prefetch={false}>
      ◆ Dungeon Party
    </Link>
  ),
  children,
}: {
  brand?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="app-header">
      {brand}
      {children && <div className="app-links">{children}</div>}
    </header>
  );
}
