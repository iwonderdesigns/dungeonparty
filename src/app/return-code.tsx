"use client";
import { useRef, useState } from "react";

// Keep the code itself collapsed because players often share their screens.
export function ReturnCode({
  secret,
  copied,
  onCopied,
  dismiss,
}: {
  secret: string;
  copied: boolean;
  onCopied: () => void;
  dismiss: () => void;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const [failed, setFailed] = useState(false);
  return (
    <div className="return-code">
      <details ref={details}>
        <summary className="cursor-pointer">Save private return code</summary>
        <aside>
          <p>
            Keep this private. It lets you reclaim your seat on another device.
          </p>
          <code className="break-all" data-testid="secret">
            {secret}
          </code>
          <button className="block" onClick={dismiss}>
            I saved my code
          </button>
        </aside>
      </details>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(secret);
            setFailed(false);
            onCopied();
          } catch {
            setFailed(true);
            if (details.current) details.current.open = true;
          }
        }}
      >
        Copy code
      </button>
      <p aria-live="polite">
        {copied
          ? "Copied. Keep it somewhere private."
          : failed
            ? "Copy the code above by hand."
            : "Needed to return on another device. It won’t be shown again after you leave."}
      </p>
    </div>
  );
}
