import { PathIcon } from "@phosphor-icons/react/dist/csr/Path";
import type { Glyph } from "../contracts/game";
import { HandPalmIcon } from "@phosphor-icons/react/dist/csr/HandPalm";
import { PersonSimpleRunIcon } from "@phosphor-icons/react/dist/csr/PersonSimpleRun";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { EyeIcon } from "@phosphor-icons/react/dist/csr/Eye";
import { ChatCircleIcon } from "@phosphor-icons/react/dist/csr/ChatCircle";
import { BookOpenIcon } from "@phosphor-icons/react/dist/csr/BookOpen";
import { KeyIcon } from "@phosphor-icons/react/dist/csr/Key";
import { BackpackIcon } from "@phosphor-icons/react/dist/csr/Backpack";
import { SwordIcon } from "@phosphor-icons/react/dist/csr/Sword";
import { ShieldIcon } from "@phosphor-icons/react/dist/csr/Shield";
import { MagicWandIcon } from "@phosphor-icons/react/dist/csr/MagicWand";
import { HeartIcon } from "@phosphor-icons/react/dist/csr/Heart";
import { FireIcon } from "@phosphor-icons/react/dist/csr/Fire";
import { FootprintsIcon } from "@phosphor-icons/react/dist/csr/Footprints";
import { DiceFiveIcon } from "@phosphor-icons/react/dist/csr/DiceFive";
import { HandGrabbingIcon } from "@phosphor-icons/react/dist/csr/HandGrabbing";

const icons = {
  hand: HandPalmIcon,
  run: PersonSimpleRunIcon,
  search: MagnifyingGlassIcon,
  observe: EyeIcon,
  talk: ChatCircleIcon,
  read: BookOpenIcon,
  unlock: KeyIcon,
  collect: BackpackIcon,
  attack: SwordIcon,
  defend: ShieldIcon,
  magic: MagicWandIcon,
  heal: HeartIcon,
  fire: FireIcon,
  track: FootprintsIcon,
  roll: DiceFiveIcon,
  take: HandGrabbingIcon,
};

export function ActionGlyph({ glyph = "hand" }: { glyph?: Glyph }) {
  const Icon = icons[glyph];
  return (
    <Icon
      className="action-glyph"
      data-glyph={glyph}
      aria-hidden="true"
      weight="duotone"
    />
  );
}

export function RouteGlyph() {
  return <PathIcon className="action-glyph" aria-hidden="true" />;
}
