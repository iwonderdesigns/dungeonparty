"use client";

import { useId, useState, type FormEvent } from "react";
import {
  ability,
  abilityNames,
  diceNotation,
  maxDice,
  rollSides,
  type View,
} from "../contracts/game";
import { escapeDialog, showDialog } from "./dialog";
import { Field, SelectField } from "./field";
import { ModalLayout } from "./modal-layout";
import type { Intent } from "./table";

type Act = (intent: Intent) => void;

// The GM asks one hero to roll. That player rolls, and everyone sees the result.
export function RollRequest({ view, act }: { view: View; act: Act }) {
  const { party, rollRequest: request } = view;
  if (view.terminal || !party?.ready) return null;
  if (!request)
    return view.role === "dm" ? <AskForRoll party={party} act={act} /> : null;
  const { requestId, modifier } = request;
  const dice =
    diceNotation(request.dice) +
    (modifier ? (modifier < 0 ? " − " : " + ") + Math.abs(modifier) : "");
  return (
    <div className="roll-request" aria-live="polite">
      <small className="eyebrow">
        {request.mine
          ? "The GM asks for a roll"
          : "Waiting for " + request.name + " to roll"}
      </small>
      {request.reason && <strong>{request.reason}</strong>}
      <p>
        {[
          request.ability && abilityNames[request.ability] + " check",
          dice,
          request.dc && "DC " + request.dc,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {request.mine && (
        <button
          type="button"
          data-roll
          className="choice"
          onClick={() => act({ type: "roll", requestId })}
        >
          Roll {diceNotation(request.dice)}
          {party.seat === undefined && " for " + request.name}
        </button>
      )}
      {view.role === "dm" && (
        <button
          type="button"
          onClick={() => act({ type: "cancelRoll", requestId })}
        >
          Cancel roll request
        </button>
      )}
    </div>
  );
}

type Draft = {
  hero: string;
  ability: string;
  dc: string;
  reason: string;
  counts: Record<number, string>;
};

// The draft outlives the dialog, so closing it or a refused request loses
// nothing. An accepted request replaces this component and clears it.
function AskForRoll({
  party,
  act,
}: {
  party: NonNullable<View["party"]>;
  act: Act;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>({
    hero: String(party.lead),
    ability: "",
    dc: "",
    reason: "",
    counts: { 20: "1" },
  });
  return (
    <>
      <button
        type="button"
        className="ask-roll"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        Ask for a roll
      </button>
      {open && (
        <RollForm
          party={party}
          draft={draft}
          change={(next) => setDraft({ ...draft, ...next })}
          close={() => setOpen(false)}
          act={act}
        />
      )}
    </>
  );
}

function RollForm({
  party,
  draft,
  change,
  close,
  act,
}: {
  party: NonNullable<View["party"]>;
  draft: Draft;
  change: (next: Partial<Draft>) => void;
  close: () => void;
  act: Act;
}) {
  const id = useId();
  const [invalid, setInvalid] = useState(false);
  const dice = rollSides.flatMap((sides) =>
    Array.from(
      { length: Math.min(99, Number(draft.counts[sides]) || 0) },
      () => sides,
    ),
  );
  const wrong = !dice.length || dice.length > maxDice;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (wrong) {
      setInvalid(true);
      event.currentTarget
        .querySelector<HTMLElement>(".roll-dice input")
        ?.focus();
      return;
    }
    close();
    act({
      type: "requestRoll",
      hero: Number(draft.hero),
      ability: ability.options.find((key) => key === draft.ability),
      dc: draft.dc ? Number(draft.dc) : undefined,
      dice,
      reason: draft.reason.trim() || undefined,
    });
  }
  return (
    <dialog
      className="roll-form"
      aria-labelledby={id}
      ref={showDialog}
      onKeyDown={escapeDialog(close)}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <form onSubmit={submit}>
        <ModalLayout
          heading={<h2 id={id}>Ask for a roll</h2>}
          actions={
            <>
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button className="primary">Send roll request</button>
            </>
          }
        >
          <div className="roll-fields">
            <SelectField
              label="Hero"
              className="standard-input"
              data-first-focus
              value={draft.hero}
              onChange={(e) => change({ hero: e.target.value })}
            >
              {party.sheets.map(
                (hero, i) =>
                  hero && (
                    <option key={i} value={i}>
                      {i + 1} · {hero.name}
                    </option>
                  ),
              )}
            </SelectField>
            <SelectField
              label="Stat"
              className="standard-input"
              value={draft.ability}
              onChange={(e) => change({ ability: e.target.value })}
            >
              <option value="">None</option>
              {ability.options.map((key) => {
                const score = party.sheets[Number(draft.hero)]?.stats[key] ?? 0;
                return (
                  <option key={key} value={key}>
                    {abilityNames[key]} ({score < 0 ? "−" : "+"}
                    {Math.abs(score)})
                  </option>
                );
              })}
            </SelectField>
            <Field
              label="DC (optional)"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={draft.dc}
              onChange={(e) => change({ dc: e.target.value })}
            />
          </div>
          <fieldset className="roll-dice" aria-describedby={id + "-dice"}>
            <legend>Number of each die</legend>
            <small
              id={id + "-dice"}
              role={invalid && wrong ? "alert" : undefined}
              data-error={(invalid && wrong) || undefined}
            >
              {invalid && wrong
                ? "Choose between 1 and " + maxDice + " dice in total."
                : dice.length
                  ? "Rolls " + diceNotation(dice) + " and adds them together."
                  : "Choose up to " + maxDice + " dice in total."}
            </small>
            {rollSides.map((sides) => (
              <Field
                key={sides}
                label={"d" + sides}
                type="number"
                inputMode="numeric"
                min={0}
                max={maxDice}
                placeholder="0"
                value={draft.counts[sides] ?? ""}
                aria-invalid={(invalid && wrong) || undefined}
                onChange={(e) =>
                  change({
                    counts: { ...draft.counts, [sides]: e.target.value },
                  })
                }
              />
            ))}
          </fieldset>
          <Field
            label="Reason (optional)"
            help="Everyone in the room sees this."
            maxLength={100}
            value={draft.reason}
            onChange={(e) => change({ reason: e.target.value })}
          />
        </ModalLayout>
      </form>
    </dialog>
  );
}
