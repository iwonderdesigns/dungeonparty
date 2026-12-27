"use client";

import { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { JournalEntry, RollEvent } from "../contracts/game";
import { escapeDialog, showDialog } from "./dialog";
import { ModalLayout } from "./modal-layout";
import { RichText } from "./rich-text";
import { dicePainter } from "./dice";

type Throw = { entry: JournalEntry; roll: RollEvent };

// A poll can deliver multiple moves, or the same history after a reconnect.
// Start at the current snapshot on mount, then queue new draws in commit order.
export function RollDialogs({
  history,
  observedSeq,
}: {
  history: JournalEntry[];
  observedSeq: string;
}) {
  const [seen, setSeen] = useState(observedSeq);
  const [queue, setQueue] = useState<Throw[]>([]);
  if (BigInt(observedSeq) > BigInt(seen)) {
    setSeen(observedSeq);
    const fresh = history.flatMap((entry) =>
      (entry.rolls ?? [])
        .filter((roll) => BigInt(roll.seq) >= BigInt(seen))
        .map((roll) => ({ entry, roll })),
    );
    if (fresh.length) setQueue([...queue, ...fresh]);
  }
  // Open after the page has moved focus to the next control, so closing returns
  // there. Fall back to the result when the control that rolled is gone.
  const current = useDeferredValue(queue[0]);
  const open = !!current;
  useEffect(() => {
    if (!open) return;
    return () => {
      // The GM's result may be in a hidden tab, which cannot take focus.
      for (const next of ["[data-outcome]", "[data-exit]", "h1"])
        if (document.activeElement === document.body)
          document.querySelector<HTMLElement>(next)?.focus();
    };
  }, [open]);
  if (!current) return null;
  return createPortal(
    <RollDialog
      key={current.roll.seq + ":" + current.roll.kind}
      {...current}
      close={() => setQueue((q) => q.slice(1))}
    />,
    document.body,
  );
}

function RollDialog({ entry, roll, close }: Throw & { close: () => void }) {
  const id = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const paint = dicePainter(canvas.current!, roll);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    let frame: number;
    function draw() {
      const t = motion.matches
        ? 1
        : Math.min(1, (performance.now() - start) / 1900);
      paint(t);
      if (t < 1) frame = requestAnimationFrame(draw);
      else setDone(true);
    }
    draw();
    return () => cancelAnimationFrame(frame);
  }, [roll]);
  const initiative = roll.kind === "initiative";
  const actor = (roll.roller ?? entry.actor).replace(/ · ([^·]+)$/, " ($1)");
  const title = initiative ? "Rolling for initiative" : actor + " is rolling";
  const values = roll.dice.map((d) => d.value);
  // Requested dice add up. Checks count the higher d20, and a save lists the
  // damage die after its d20.
  const requested = roll.kind === "request";
  const base = requested
    ? values.reduce((sum, value) => sum + value, 0)
    : roll.kind === "save"
      ? values[0]
      : Math.max(...values);
  const modifier = (roll.total ?? base) - base;
  return (
    <dialog
      className="roll-dialog"
      data-rolling={!done}
      aria-labelledby={id}
      ref={showDialog}
      onKeyDown={escapeDialog(close)}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <ModalLayout
        heading={<h2 id={id}>{title}</h2>}
        actions={
          <button
            type="button"
            className="primary"
            data-first-focus
            onClick={close}
          >
            Close
          </button>
        }
      >
        <div className="roll-purpose">
          {roll.kind === "save" && (
            <small className="eyebrow">Saving throw</small>
          )}
          {roll.skill && (
            <small className="eyebrow">
              {roll.skill} check
              {!requested && roll.dice.length > 1 ? " · Advantage" : ""}
            </small>
          )}
          {initiative ? "Party and opponents" : entry.action}
        </div>
        <canvas ref={canvas} width={300} height={128} aria-hidden="true" />
        <div className="roll-outcome" aria-live="polite" aria-atomic="true">
          {done ? (
            <>
              <strong data-passed={roll.passed}>
                {initiative
                  ? "Initiative"
                  : roll.passed === undefined
                    ? "Total " + roll.total
                    : roll.kind === "attack"
                      ? roll.passed
                        ? "Hit!"
                        : "Miss!"
                      : roll.passed
                        ? "Success!"
                        : "Setback!"}
              </strong>
              <div className="roll-values">
                {roll.dice.map((d, i) => (
                  <span key={i}>
                    {d.label && d.label + " · "}d{d.sides} <b>{d.value}</b>
                  </span>
                ))}
              </div>
              {roll.total !== undefined && (
                <p>
                  {requested && values.length > 1 ? values.join(" + ") : base}
                  {modifier !== 0 &&
                    (modifier > 0 ? " + " : " − ") + Math.abs(modifier)}
                  {(modifier !== 0 || (requested && values.length > 1)) &&
                    " = " + roll.total}
                  {roll.dc !== undefined && " vs DC " + roll.dc}
                </p>
              )}
              <RichText>
                {roll.kind === "attack" || roll.kind === "save"
                  ? entry.result
                  : roll.text}
              </RichText>
            </>
          ) : (
            <span className="eyebrow">Rolling…</span>
          )}
        </div>
      </ModalLayout>
    </dialog>
  );
}
