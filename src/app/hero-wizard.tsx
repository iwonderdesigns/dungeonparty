"use client";
import { CloseButton } from "./dialog";
import { Field, SelectField } from "./field";
import { PendingButton } from "./pending-button";
import { ModalLayout } from "./modal-layout";
import { useEffect, useRef, useState } from "react";
import { ancestry, appearance, type Profile } from "../contracts/game";
import type { RoomView } from "../contracts/room";
import type { Setup } from "./lobby";
import { Sheet } from "./field-guide";

const steps = ["Identity", "Class", "Stats", "Summary"];
const titles = [
  "Who are you?",
  "Choose your class",
  "Review your stats",
  "Meet your hero",
];
const labels: Record<string, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};
function pick<T>(list: readonly T[]) {
  return list[Math.floor(Math.random() * list.length)];
}

export function HeroWizard({
  lobby,
  act,
  error,
  active,
}: {
  active?: string;
  lobby: NonNullable<RoomView["lobby"]>;
  act: (intent: Setup) => void;
  error: string;
}) {
  const { draft, options, party } = lobby;
  const modal = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, go] = useState(0);
  const [kind, choose] = useState(draft?.kind ?? 0);
  const [profile, change] = useState<Profile>(
    draft?.profile ?? {
      name: "",
      ancestry: ancestry[0],
      appearance: appearance[0],
    },
  );
  const card = options[kind];
  const stats = draft?.kind === kind ? draft.stats : card.stats;
  const summary = step === 3;
  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    modal.current?.querySelector(".modal-body")?.scrollTo(0, 0);
  }, [step]);
  useEffect(() => {
    if (error) modal.current?.close();
  }, [error]);
  function randomize() {
    const next = Math.floor(Math.random() * options.length);
    const hero = {
      name: pick([
        "Ash",
        "Pip",
        "River",
        "Moss",
        "Rue",
        "Finch",
        "Ember",
        "Lark",
        "Fern",
        "Rowan",
      ]),
      ancestry: pick(ancestry),
      appearance: pick(appearance),
    };
    change(hero);
    choose(next);
    go(3);
    act({ type: "reroll", kind: next, profile: hero });
  }
  return (
    <>
      <button className="choice" onClick={() => modal.current?.showModal()}>
        Create your hero →
      </button>
      <dialog ref={modal} className="hero-wizard" aria-labelledby="hero-title">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (summary) act({ type: "ready", kind, profile });
            else {
              change({ ...profile, name: profile.name.trim() });
              go(step + 1);
            }
          }}
        >
          <ModalLayout
            heading={
              <div className="flex items-center justify-between">
                <div>
                  <small className="eyebrow">
                    Hero creation · {step + 1} / 4
                  </small>
                  <h2 id="hero-title" ref={heading} tabIndex={-1}>
                    {titles[step]}
                  </h2>
                </div>
                <CloseButton
                  label="Close hero creator"
                  onClick={() => modal.current?.close()}
                />
              </div>
            }
            actions={
              <div className="wizard-actions">
                {step > 0 && (
                  <button type="button" onClick={() => go(step - 1)}>
                    Back
                  </button>
                )}
                <button type="button" onClick={randomize}>
                  Randomize
                </button>
                <PendingButton
                  type="submit"
                  pending={active === "ready" ? "Saving…" : undefined}
                >
                  {summary ? "Ready up" : "Next"} →
                </PendingButton>
              </div>
            }
          >
            <ol className="wizard-steps">
              {steps.map((name, i) => (
                <li key={name} aria-current={i === step ? "step" : undefined}>
                  {name}
                </li>
              ))}
            </ol>
            {step === 0 && (
              <>
                <Field
                  label="Hero name"
                  required
                  maxLength={28}
                  pattern="[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'\-]*"
                  title="Start with a letter or number. Spaces, apostrophes and hyphens are welcome."
                  value={profile.name}
                  onChange={(e) => change({ ...profile, name: e.target.value })}
                />
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <SelectField
                    label="Ancestry"
                    value={profile.ancestry}
                    onChange={(e) =>
                      change({
                        ...profile,
                        ancestry: e.target.value as Profile["ancestry"],
                      })
                    }
                  >
                    {ancestry.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </SelectField>
                  <SelectField
                    label="Appearance"
                    value={profile.appearance}
                    onChange={(e) =>
                      change({
                        ...profile,
                        appearance: e.target.value as Profile["appearance"],
                      })
                    }
                  >
                    {appearance.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </SelectField>
                </div>
                <p>
                  Ancestry and appearance are cosmetic. Choose Randomize for a
                  complete hero you can review before joining.
                </p>
              </>
            )}
            {step === 1 && (
              <>
                <div className="grid grid-cols-2 gap-x-3">
                  {options.map((o, i) => (
                    <button
                      key={i}
                      className="text-left"
                      type="button"
                      aria-pressed={kind === i}
                      onClick={() => choose(i)}
                    >
                      {o.name} · {o.hp} HP
                      <span className="block text-sm font-normal">
                        {o.attack}
                      </span>
                    </button>
                  ))}
                </div>
                <p>
                  {card.name} · Armor class {card.ac}
                  <br />
                  Trained in{" "}
                  {card.trained
                    .map((t) => t.replace(/([a-z])([A-Z])/g, "$1 $2"))
                    .join(", ")}
                </p>
              </>
            )}
            {step === 2 && (
              <>
                <p>
                  {card.name} · Add these modifiers to your d20 checks.
                  Dexterity also affects who acts first in combat.
                </p>
                <dl aria-live="polite" className="wizard-stats">
                  {Object.entries(stats).map(([key, value]) => (
                    <div key={key}>
                      <dt>{labels[key]}</dt>
                      <dd>
                        {value >= 0 ? "+" : ""}
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <button
                  type="button"
                  onClick={() => act({ type: "reroll", kind, profile })}
                >
                  Reroll stats
                </button>
                <p>
                  Reroll as often as you like. Your highest modifier stays in
                  place and the others shuffle.
                </p>
              </>
            )}
            {summary && (
              <>
                <p className="story">
                  {profile.name} · {profile.ancestry} · {profile.appearance}
                </p>
                <Sheet
                  party={party}
                  index={party.seat!}
                  hero={{ ...card, stats }}
                />
              </>
            )}
          </ModalLayout>
        </form>
      </dialog>
    </>
  );
}
