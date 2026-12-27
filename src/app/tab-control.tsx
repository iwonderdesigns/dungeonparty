"use client";

import type { ComponentProps } from "react";
const keyFor = (group: string, name: string) =>
  group + "-" + name.replaceAll(" ", "-");
export function TabPanel({
  group,
  name,
  ...props
}: ComponentProps<"div"> & { group: string; name: string }) {
  const key = keyFor(group, name);
  return (
    <div
      {...props}
      role="tabpanel"
      id={"panel-" + key}
      aria-labelledby={"tab-" + key}
    />
  );
}
export function TabControl<T extends string>({
  group,
  label,
  tabs,
  tab,
  onSelect,
  marker,
}: {
  group: string;
  label: string;
  tabs: readonly T[];
  tab: T;
  // byPointer is false for arrow keys, where focus should stay on the tabs.
  onSelect: (name: T, byPointer: boolean) => void;
  // A dot on a tab that needs attention, with the reason for screen readers.
  marker?: { tab: T; reason: string };
}) {
  return (
    <div role="tablist" aria-label={label} className="room-tabs">
      {tabs.map((name, i) => (
        <button
          type="button"
          role="tab"
          key={name}
          id={"tab-" + keyFor(group, name)}
          aria-controls={"panel-" + keyFor(group, name)}
          aria-selected={tab === name}
          tabIndex={tab === name ? 0 : -1}
          onClick={(event) => {
            onSelect(name, event.detail > 0);
          }}
          onKeyDown={(event) => {
            const targets: Partial<Record<string, number>> = {
              ArrowRight: (i + 1) % tabs.length,
              ArrowLeft: (i + tabs.length - 1) % tabs.length,
              Home: 0,
              End: tabs.length - 1,
            };
            const next = targets[event.key];
            if (typeof next !== "number") return;
            event.preventDefault();
            const button =
              event.currentTarget.parentElement?.querySelectorAll("button")[
                next
              ];
            button?.focus();
            button?.click();
          }}
        >
          {name}
          {marker?.tab === name && (
            <>
              <span className="tab-marker" aria-hidden="true" />
              <span className="sr-only"> · {marker.reason}</span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}
