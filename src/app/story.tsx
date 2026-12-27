import Image from "next/image";
import type { View } from "../contracts/game";
import { AdventureImage } from "./adventure-image";
import { RichText } from "./rich-text";

/** The scene's artwork, narration and anything that has changed since. */
export function Story({ view }: { view: View }) {
  return (
    <>
      {view.image && (
        <AdventureImage
          asset={view.image}
          alt={view.location}
          className="scene-art adventure-art"
        />
      )}
      {view.illustration && (
        <Image
          className="scene-art"
          unoptimized
          loading="eager"
          src={`/scenes/${view.illustration.asset}.webp`}
          alt={view.illustration.alt}
          width={view.illustration.width}
          height={view.illustration.height}
        />
      )}
      <RichText story>{view.read}</RichText>
      {view.updates?.map((text, i) => (
        <RichText key={i}>{text}</RichText>
      ))}
    </>
  );
}

/** The last public result. */
export function Outcome({ view }: { view: View }) {
  const latest = view.history.at(-1);
  const log = view.party?.log;
  if (!log) return null;
  return (
    <div data-outcome tabIndex={-1} role="status" aria-atomic="true">
      {latest ? (
        <>
          <small className="eyebrow">Last action · {latest.actor}</small>
          <strong>{latest.action}</strong>
          <RichText>{latest.result}</RichText>
          {(latest.successImage || latest.failureImage) && (
            <AdventureImage
              asset={latest.successImage ?? latest.failureImage!}
              alt={
                (latest.successImage ? "Success · " : "Failure · ") +
                latest.action
              }
              className="action-art"
            />
          )}
        </>
      ) : (
        <>
          <small className="eyebrow">Last result</small>
          <RichText>{log}</RichText>
        </>
      )}
    </div>
  );
}
