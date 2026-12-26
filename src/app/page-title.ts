import { useEffect } from "react";

const app = "Dungeon Party";
/** Name the tab after what is open. Each page's metadata sets the starting title. */
export function usePageTitle(name?: string) {
  useEffect(() => {
    if (!name) return;
    const before = document.title;
    const title = name + " · " + app;
    document.title = title;
    return () => {
      // Navigation may already have set the next page's title.
      if (document.title === title) document.title = before;
    };
  }, [name]);
}
