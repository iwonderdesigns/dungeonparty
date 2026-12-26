import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { SwapIcon } from "@phosphor-icons/react/dist/csr/Swap";
import { IconButton } from "../icon-button";
import { TrashIcon } from "@phosphor-icons/react/dist/csr/Trash";
import { ImageSquareIcon } from "@phosphor-icons/react/dist/csr/ImageSquare";
import { AdventureImage } from "../adventure-image";
import { maxMapBytes } from "../../contracts/adventure";
import type { BackgroundRequest } from "./use-story-background";

// Keep the request alive across tabs and apply the result to the latest draft.
export function useImageUpload<T>(
  request: BackgroundRequest,
  apply: (target: T, asset: string) => void,
) {
  const [pending, setPending] = useState<{ file: File; target: T }>();
  const [error, setError] = useState("");
  const finish = useEffectEvent(apply);
  useEffect(() => {
    if (!pending) return;
    let active = true;
    const { file, target } = pending;
    async function upload() {
      if (!file.size || file.size > maxMapBytes)
        throw Error("Choose a PNG, JPEG or WebP up to 4 MB.");
      const { id } = await (await request(file)).json();
      if (active) finish(target, id);
    }
    upload()
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setPending(undefined);
      });
    return () => {
      active = false;
    };
  }, [pending, request]);
  return {
    pending,
    error,
    clear: () => {
      setPending(undefined);
      setError("");
    },
    start(file: File, target: T) {
      setError("");
      setPending({ file, target });
    },
  };
}

type ImageFieldProps = {
  asset?: string;
  upload: (file: File) => void;
  remove: () => void;
  disabled: boolean;
};

export function ImageCard({
  title,
  description,
  ...props
}: ImageFieldProps & {
  title: string;
  description: string;
}) {
  const heading = useId();
  return (
    <div className="image-card" role="group" aria-labelledby={heading}>
      <ImageField {...props} label={title + " image"} alt={title} />
      <div className="image-caption">
        <h3 id={heading}>{title}</h3>
        <p>{description}</p>
      </div>
    </div>
  );
}

export function ImageField({
  alt,
  ...props
}: ImageFieldProps & { label: string; alt: string }) {
  return (
    <div className={"image-field" + (props.asset ? "" : " empty")}>
      {props.asset ? (
        <>
          <AdventureImage
            asset={props.asset}
            alt={alt}
            className="image-preview"
          />
          <div className="cover-controls">
            <ImageControls {...props} />
          </div>
        </>
      ) : (
        <ImageControls {...props} placeholder />
      )}
    </div>
  );
}

export function ImageControls({
  label,
  asset,
  upload,
  remove,
  disabled,
  action = asset ? "Replace image" : "Add image",
  removeLabel = "Remove image",
  icon,
  removeIcon,
  placeholder,
}: ImageFieldProps & {
  /** Fill an empty slot with one large button. */
  placeholder?: boolean;
  label: string;
  action?: string;
  removeLabel?: string;
  icon?: React.ReactNode;
  removeIcon?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        aria-label={label}
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) upload(file);
        }}
      />
      {placeholder ? (
        <button
          type="button"
          className="add-image"
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          <ImageSquareIcon aria-hidden="true" size={22} />
          <span>
            {action} <small>PNG, JPEG or WebP up to 4 MB</small>
          </span>
        </button>
      ) : (
        <IconButton
          label={action}
          info={action + " · PNG, JPEG or WebP up to 4 MB"}
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          {icon ?? (asset ? <SwapIcon /> : <ImageSquareIcon />)}
        </IconButton>
      )}
      {asset && (
        <IconButton label={removeLabel} disabled={disabled} onClick={remove}>
          {removeIcon ?? <TrashIcon />}
        </IconButton>
      )}
    </>
  );
}
