import { useId, useState, useRef } from "react";
import { SquaresFourIcon } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { QuestionIcon } from "@phosphor-icons/react/dist/csr/Question";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { ModalLayout } from "../modal-layout";
import { IconButton } from "../icon-button";
import { CloseButton, showDialog, escapeDialog, useConfirm } from "../dialog";
import { ImageControls, useImageUpload } from "./image-field";
import type { BackgroundRequest } from "./use-story-background";
import { SpriteArt } from "../map-art";
import {
  customGlyph,
  footprint,
  itemSizing,
  spriteLabel,
  sprites,
} from "../../contracts/maps";
import type { CustomObject } from "../../contracts/adventure";
const featured = [
  "Tree",
  "Flowers",
  "House",
  "Footbridge",
  "Door",
  "DoubleDoor",
  "Chest",
  "MediumTable",
  "WoodChair",
] as const;
const library = [...new Set([...featured, ...sprites])];
type Sprite = (typeof sprites)[number];

export type ObjectLibraryData = {
  adventureId: string;
  library?: { editing?: string };
  navigate: (library?: { editing?: string }) => void;
  artwork: BackgroundRequest;
  objects: CustomObject[];
  save: (objects: CustomObject[]) => void;
};
export type Brush = Sprite | CustomObject;

const recentLimit = 6;
function brushKey(item: Brush) {
  return typeof item === "string" ? item : item.id;
}

// Only remember identifiers. Resolve artwork and names from the current draft.
export function useRecentObjects(data?: ObjectLibraryData) {
  const storageKey = data && "workshop:objects:" + data.adventureId;
  const [keys, setKeys] = useState<string[]>(() => {
    if (!storageKey) return [];
    try {
      const stored: unknown = JSON.parse(
        localStorage.getItem(storageKey) ?? "[]",
      );
      return Array.isArray(stored) ? stored.slice(0, recentLimit) : [];
    } catch {
      return [];
    }
  });
  const recent = keys
    .map(
      (key) =>
        library.find((item) => item === key) ??
        data?.objects.find((item) => item.id === key),
    )
    .filter((item) => item !== undefined);
  function remember(item: Brush) {
    const next = [...new Set([brushKey(item), ...recent.map(brushKey)])].slice(
      0,
      recentLimit,
    );
    setKeys(next);
    try {
      if (storageKey) localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Keep the current session usable when browser storage is disabled.
    }
  }
  const shortcuts =
    recent.length || !data
      ? recent
      : [...data.objects, ...library].slice(0, recentLimit);
  return { shortcuts, remember };
}

function ObjectIcon({ item }: { item: Brush }) {
  const sprite = typeof item === "string" ? item : "Custom";
  const [w, h] = footprint(sprite);
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 8 8"
      style={{ aspectRatio: w + "/" + h }}
    >
      <SpriteArt
        sprite={sprite}
        symbol={typeof item === "object" ? item.symbol : undefined}
        image={typeof item === "object" ? item.image : undefined}
      />
    </svg>
  );
}

export function RecentObjects({
  items,
  active,
  pick,
  open,
}: {
  items: Brush[];
  active?: Brush;
  pick: (item: Brush) => void;
  open: () => void;
}) {
  return (
    <>
      <div className="recent-objects" key={items[0] && brushKey(items[0])}>
        {items.map((item) => (
          <IconButton
            key={brushKey(item)}
            label={typeof item === "string" ? spriteLabel(item) : item.name}
            aria-pressed={!!active && brushKey(active) === brushKey(item)}
            onClick={() => pick(item)}
          >
            <ObjectIcon item={item} />
          </IconButton>
        ))}
      </div>
      <IconButton
        label="Browse objects"
        info="Open the full object library"
        aria-haspopup="dialog"
        className="browse-objects"
        onClick={open}
      >
        <SquaresFourIcon aria-hidden="true" />
      </IconButton>
    </>
  );
}

function CustomObjectDialog({
  artwork,
  item,
  close,
  save,
  remove,
}: {
  artwork: BackgroundRequest;
  item?: CustomObject;
  close: () => void;
  save: (item: CustomObject) => void;
  remove: (item: CustomObject) => void;
}) {
  const title = useId();
  const help = useId();
  const [name, setName] = useState(item?.name ?? "");
  const [value, setValue] = useState(item?.symbol ?? "");
  const [image, setImage] = useState(item?.image);
  const photo = useImageUpload(artwork, (_: void, asset) => setImage(asset));
  const { ask, confirmation } = useConfirm();
  const symbol = value.trim();
  function dismiss() {
    if (
      !photo.pending &&
      name === (item?.name ?? "") &&
      value === (item?.symbol ?? "") &&
      image === item?.image
    )
      return close();
    ask({
      title: "Discard your changes?",
      text: "What you entered for this object will be lost.",
      confirm: "Discard changes",
      cancel: "Keep editing",
      danger: true,
      onConfirm: close,
    });
  }
  const valid = customGlyph.safeParse(symbol).success;
  const ready = !photo.pending && name.trim() && (valid || (!symbol && image));
  return (
    <dialog
      ref={showDialog}
      className="entry-editor"
      aria-labelledby={title}
      onKeyDown={escapeDialog(dismiss)}
      onCancel={(event) => {
        // A dismissed file picker also sends a cancel event.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        dismiss();
      }}
    >
      {confirmation}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (ready)
            save({
              id: item?.id ?? crypto.randomUUID(),
              name: name.trim(),
              symbol: symbol || "◆",
              image,
            });
        }}
      >
        <ModalLayout
          heading={
            <div className="entry-heading">
              <h2 id={title}>{item ? "Edit" : "New"} custom object</h2>
            </div>
          }
          actions={
            <>
              {item && (
                <button
                  className="danger"
                  type="button"
                  onClick={() => {
                    ask({
                      title: "Delete this object?",
                      text: `“${item.name}” will leave this adventure’s library. Placed copies will stay on their maps.`,
                      confirm: "Delete object",
                      danger: true,
                      onConfirm: () => remove(item),
                    });
                  }}
                >
                  Delete
                </button>
              )}
              <button type="button" onClick={dismiss}>
                Cancel
              </button>
              <button type="submit" className="primary" disabled={!ready}>
                {item ? "Save changes" : "Create and place"}
              </button>
            </>
          }
        >
          <div className="custom-object">
            <fieldset>
              <legend>Image</legend>
              <div className="piece-art-controls">
                <svg
                  className="piece-art-preview"
                  aria-hidden="true"
                  viewBox="0 0 8 8"
                >
                  <SpriteArt
                    sprite="Custom"
                    symbol={valid ? symbol : "◆"}
                    image={image}
                  />
                </svg>
                <ImageControls
                  label="Custom object image"
                  action={image ? "Replace image" : "Upload image"}
                  asset={image}
                  disabled={!!photo.pending}
                  upload={(file) => photo.start(file)}
                  remove={() => {
                    photo.clear();
                    setImage(undefined);
                  }}
                />
              </div>
            </fieldset>
            <label>
              Symbol
              <input
                placeholder={image ? "◆" : "🗝️"}
                value={value}
                aria-invalid={!!symbol && !valid}
                aria-describedby={help}
                onChange={(event) => setValue(event.target.value)}
              />
            </label>
            <label>
              Object name
              <input
                data-first-focus
                placeholder="Brass key"
                maxLength={90}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <small id={help} role="status" data-error={!!symbol && !valid}>
              {symbol && !valid
                ? "Use one emoji, symbol or letter."
                : photo.pending
                  ? "Uploading…"
                  : image
                    ? "The image appears on the map. The symbol is a fallback."
                    : "Upload an image or type one emoji, symbol or letter."}
            </small>
            {photo.error && <small role="alert">{photo.error}</small>}

            <small>
              {item
                ? "Changes apply to future placements. Copies already on maps stay as they are."
                : "Saves this object for every scene in this adventure."}
            </small>
          </div>
        </ModalLayout>
      </form>
    </dialog>
  );
}

export function ObjectLibrary({
  data,
  active,
  onPick,
  close,
}: {
  data: ObjectLibraryData;
  active?: Brush;
  onPick: (item: Brush) => void;
  close: () => void;
}) {
  const { objects, artwork, save } = data;
  const title = useId();
  const descriptionId = useId();
  const launcher = useRef<HTMLButtonElement>(null);
  const selected = data.library?.editing;
  const editing =
    selected === "new" ? "new" : objects.find((o) => o.id === selected);
  function edit(item?: CustomObject | "new") {
    data.navigate({ editing: item === "new" ? item : item?.id });
  }
  return (
    <dialog
      ref={showDialog}
      className="object-library"
      aria-labelledby={title}
      onKeyDown={(event) => {
        event.stopPropagation();
        escapeDialog(close)(event);
      }}
      onCancel={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <ModalLayout
        heading={
          <div className="entry-heading">
            <h2 id={title} tabIndex={-1}>
              All objects
            </h2>
            <span>{library.length + objects.length} objects</span>
            <CloseButton onClick={close} />
          </div>
        }
      >
        <div className="map-items" role="group" aria-label="Map objects">
          <button
            className="object-tile"
            ref={launcher}
            type="button"
            aria-label="Custom"
            aria-haspopup="dialog"
            onClick={() => edit("new")}
          >
            <QuestionIcon size={48} aria-hidden="true" />
            <strong>Custom</strong>
            <small>Create new</small>
          </button>
          {[...objects, ...library].map((item) => {
            const custom = typeof item !== "string" ? item : undefined;
            const sprite = typeof item === "string" ? item : "Custom";
            const id = custom?.id ?? sprite;
            const label = custom?.name ?? spriteLabel(sprite);
            const [w, h] = footprint(sprite);
            return (
              <div key={id} className="object-slot">
                <button
                  type="button"
                  className="object-tile"
                  aria-label={label}
                  aria-describedby={descriptionId + id}
                  aria-pressed={
                    custom
                      ? typeof active === "object" && active.id === id
                      : active === sprite
                  }
                  onClick={() => onPick(item)}
                >
                  <ObjectIcon item={item} />
                  <strong>{label}</strong>
                  <small id={descriptionId + id}>
                    {w} × {h}
                    <b aria-hidden="true"> · </b>
                    <span>
                      {itemSizing(sprite) === "fixed" ? "Fixed" : "Resizable"}
                    </span>
                  </small>
                </button>
                {custom && (
                  <IconButton
                    className="edit-object"
                    label={"Edit " + label}
                    aria-haspopup="dialog"
                    onClick={() => edit(custom)}
                  >
                    <PencilSimpleIcon size={18} aria-hidden="true" />
                  </IconButton>
                )}
              </div>
            );
          })}
        </div>
      </ModalLayout>
      {editing && (
        <CustomObjectDialog
          artwork={artwork}
          item={editing === "new" ? undefined : editing}
          close={() => edit(undefined)}
          save={(item) => {
            if (editing === "new") {
              save([item, ...objects]);
              onPick(item);
            } else {
              save(objects.map((o) => (o.id === item.id ? item : o)));
              edit(undefined);
            }
          }}
          remove={(item) => {
            save(objects.filter((o) => o.id !== item.id));
            edit(undefined);
            requestAnimationFrame(() => launcher.current?.focus());
          }}
        />
      )}
    </dialog>
  );
}
