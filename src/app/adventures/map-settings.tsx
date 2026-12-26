"use client";
import { ModalLayout } from "../modal-layout";
import { Dropdown } from "./dropdown";

import { useId, useRef, useState } from "react";
import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import { LeafIcon } from "@phosphor-icons/react/dist/csr/Leaf";
import { ResizeIcon } from "@phosphor-icons/react/dist/csr/Resize";
import { SwapIcon } from "@phosphor-icons/react/dist/csr/Swap";
import { layouts } from "../../contracts/maps";
import { IconButton } from "../icon-button";

export function MapSettings({
  title,
  width,
  height,
  resize,
  apply,
}: {
  title?: string;
  width: number;
  height: number;
  resize: (width: number, height: number) => void;
  apply: (index: number) => void;
}) {
  const [template, setTemplate] = useState("");
  const picker = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const description = useId();
  return (
    <>
      <details ref={picker} className="dock scene-picker">
        <summary
          title="Map size and templates"
          aria-label="Map size and templates"
        >
          <LeafIcon weight="fill" />
          <span>{title || "Map settings"}</span>
          <CaretDownIcon />
        </summary>
        <form
          className="map-size"
          key={width + "x" + height}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            resize(Number(data.get("cols")), Number(data.get("rows")));
          }}
        >
          <label>
            Columns
            <input
              type="number"
              name="cols"
              min={5}
              max={60}
              required
              defaultValue={width}
            />
          </label>
          <label>
            Rows
            <input
              type="number"
              name="rows"
              min={5}
              max={60}
              required
              defaultValue={height}
            />
          </label>
          <IconButton type="submit" label="Resize" info="Resize map">
            <ResizeIcon />
          </IconButton>
        </form>
        <div className="map-template">
          <label>
            Map template
            <Dropdown
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
            >
              <option value="" disabled>
                Choose a template
              </option>
              {layouts.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </Dropdown>
          </label>
          <IconButton
            label="Apply template"
            disabled={!template}
            aria-haspopup="dialog"
            onClick={() => dialog.current?.showModal()}
          >
            <SwapIcon />
          </IconButton>
        </div>
      </details>
      <dialog
        ref={dialog}
        className="template-confirm"
        aria-labelledby={heading}
        aria-describedby={description}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <ModalLayout
          heading={<h2 id={heading}>Replace this map?</h2>}
          actions={
            <form method="dialog">
              <button>Cancel</button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  dialog.current?.close();
                  apply(Number(template));
                  setTemplate("");
                  if (picker.current) {
                    picker.current.open = false;
                    picker.current.querySelector("summary")?.focus();
                  }
                }}
              >
                Replace map
              </button>
            </form>
          }
        >
          <p id={description}>
            Applying <strong>{layouts[Number(template)]}</strong> will replace{" "}
            {title ? <strong>{title}’s map</strong> : "this map"}, including its
            dimensions, terrain, structures, items and party starting positions.
          </p>
        </ModalLayout>
      </dialog>
    </>
  );
}
