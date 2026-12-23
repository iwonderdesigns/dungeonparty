import type { ComponentProps } from "react";
import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";

type DropdownProps =
  | ({ as?: never } & ComponentProps<"select">)
  | ({ as: "button" } & ComponentProps<"button">);

// Keep native menus for text options and share the trigger with the glyph picker.
export function Dropdown(props: DropdownProps) {
  return (
    <span className="editor-dropdown">
      {props.as === "button" ? (
        <DropdownButton {...props} />
      ) : (
        <select {...props} />
      )}
      <CaretDownIcon aria-hidden="true" />
    </span>
  );
}

function DropdownButton({
  as: Trigger,
  ...props
}: Extract<DropdownProps, { as: "button" }>) {
  return <Trigger type="button" {...props} />;
}
