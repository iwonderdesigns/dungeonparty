"use client";

export function TabControl<T extends string>({
  label,
  tabs,
  tab,
  onSelect,
}: {
  label: string;
  tabs: readonly T[];
  tab: T;
  onSelect: (name: T) => void;
}) {
  const keyFor = (name: T) => name.replaceAll(" ", "-");
  return (
    <div role="tablist" aria-label={label} className="room-tabs">
      {tabs.map((name, i) => (
        <button
          type="button"
          role="tab"
          key={name}
          id={"tab-" + keyFor(name)}
          aria-controls={"panel-" + keyFor(name)}
          aria-selected={tab === name}
          tabIndex={tab === name ? 0 : -1}
          onClick={() => {
            onSelect(name);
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
            const button = document.getElementById("tab-" + keyFor(tabs[next]));
            button?.focus();
            button?.click();
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
