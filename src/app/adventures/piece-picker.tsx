"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Dropdown } from "../dropdown";
import { column, SpriteArt } from "../map-art";
import { spriteLabel, type VisiblePiece } from "../../contracts/maps";

function PieceLabel({ piece }: { piece?: VisiblePiece }) {
  if (!piece) return <span>Inspect an object</span>;
  return (
    <>
      <svg aria-hidden="true" viewBox="0 0 8 8">
        <SpriteArt
          sprite={piece.sprite}
          symbol={piece.symbol}
          image={piece.image}
        />
      </svg>
      <span>
        {!piece.movable ? "🔒 " : ""}
        {piece.hidden ? "Hidden · " : ""}
        {piece.name || spriteLabel(piece.sprite)}
      </span>
      <small>
        {column(piece.x)}
        {piece.y + 1}
      </small>
    </>
  );
}

export function PiecePicker({
  pieces,
  selected,
  onSelect,
}: {
  pieces: VisiblePiece[];
  selected?: VisiblePiece;
  onSelect: (id: string) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const open = active !== null;
  const current = pieces.findIndex((v) => v.id === selected?.id) + 1;
  function pick(index: number) {
    setActive(null);
    onSelect(pieces[index - 1]?.id ?? "");
  }
  useLayoutEffect(() => {
    if (!open) return;
    const list = menu.current!;
    const button = trigger.current!;
    function position() {
      const rect = button.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom;
      const above = below < 260 && rect.top > below;
      Object.assign(list.style, {
        width: rect.width + "px",
        left: rect.left + "px",
        maxHeight: Math.min(340, (above ? rect.top : below) - 12) + "px",
        top: above ? "auto" : rect.bottom + 4 + "px",
        bottom: above ? window.innerHeight - rect.top + 4 + "px" : "auto",
      });
    }
    position();
    list.showPopover();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      list.hidePopover();
    };
  }, [open]);
  useLayoutEffect(() => {
    if (active !== null)
      menu.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <>
      <Dropdown
        as="button"
        ref={trigger}
        className="piece-choice"
        role="combobox"
        aria-label="Inspect object"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? id + "-" + active : undefined}
        onClick={(event) => {
          event.currentTarget.focus();
          setActive(open ? null : current);
        }}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          e.stopPropagation();
          const index = active ?? current;
          switch (e.key) {
            case "ArrowDown":
              setActive(Math.min(index + 1, pieces.length));
              break;
            case "ArrowUp":
              setActive(Math.max(0, index - 1));
              break;
            case "Home":
              setActive(0);
              break;
            case "End":
              setActive(pieces.length);
              break;
            case "Escape":
              setActive(null);
              break;
            case "Enter":
            case " ":
              if (open) pick(index);
              else setActive(current);
              break;
            default: {
              if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey)
                return;
              for (let i = 0; i < pieces.length; i++) {
                const next = (index + i) % pieces.length;
                if (
                  pieces[next].name
                    .toLowerCase()
                    .startsWith(e.key.toLowerCase())
                ) {
                  setActive(next + 1);
                  break;
                }
              }
            }
          }
          e.preventDefault();
        }}
      >
        <PieceLabel piece={selected} />
      </Dropdown>
      <div
        id={id}
        className="piece-list"
        role="listbox"
        aria-label="Map objects"
        popover="manual"
        ref={menu}
        onMouseDown={(e) => e.preventDefault()}
      >
        {open &&
          [undefined, ...pieces].map((piece, i) => (
            <div
              key={piece?.id ?? ""}
              className="piece-choice"
              id={id + "-" + i}
              role="option"
              aria-selected={current === i}
              data-active={active === i}
              onClick={() => pick(i)}
            >
              <PieceLabel piece={piece} />
            </div>
          ))}
      </div>
    </>
  );
}
