const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const minute = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

/** The only date format in the interface. Use `time` where the hour matters. */
export function Timestamp({
  value,
  time,
}: {
  value: string | null;
  time?: boolean;
}) {
  if (!value) return "Unknown";
  return (
    <time dateTime={value}>
      {(time ? minute : day).format(new Date(value))}
    </time>
  );
}
