import { ActionGlyph } from "./action-glyph";
import { AdventureImage } from "./adventure-image";
import type { Glyph } from "../contracts/game";
import type { ReactNode } from "react";

// Only presentation fields shared by the authorized views belong here.
export function MoveSummary({
  label,
  glyph,
  image,
  check,
  children,
  prefix,
}: {
  label: string;
  glyph?: Glyph;
  image?: string;
  check?: string;
  children?: ReactNode;
  prefix?: string;
}) {
  return (
    <>
      <strong>
        <ActionGlyph glyph={glyph} /> {prefix}
        {label}
      </strong>
      {image && <AdventureImage asset={image} alt="" className="action-art" />}
      {children}
      {check && <small className="eyebrow">{check}</small>}
    </>
  );
}
