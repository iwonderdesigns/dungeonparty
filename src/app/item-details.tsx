import type { ItemDescription } from "../contracts/game";
import { RichText } from "./rich-text";

export function ItemDetails({ description, gmDescription }: ItemDescription) {
  return (
    <>
      <RichText>{description}</RichText>
      {gmDescription && (
        <aside className="item-private">
          <strong>GM description · Private</strong>
          <RichText>{gmDescription}</RichText>
        </aside>
      )}
    </>
  );
}
