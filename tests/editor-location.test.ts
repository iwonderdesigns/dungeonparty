import { expect, test } from "vitest";
import { createDraft, blankAction } from "../src/contracts/adventure";
import { editorView, editorURL } from "../src/app/adventures/editor-location";

const draft = createDraft(true);
const scene = draft.scenes[0];
const piece = scene.sceneMap!.pieces.at(-1)!;
piece.inspect = blankAction();
piece.link = { item: "lens", mode: "inspect" };
draft.things.push({ id: "lit", item: false, name: "Lit" });
function read(search: string) {
  return editorView(new URLSearchParams(search), draft);
}
const base = "tab=items&modal1=edititem|lens";
const sceneLink = "editscene|" + scene.id;

test("a bad or missing layer stops at the last usable editor", () => {
  for (const modal of [
    "editscene|missing",
    "editaction|" + scene.id + "|-1",
    "editroute|" + scene.id + "|7",
    "unknown",
    "editinspect|" + scene.id + "|absent",
    "",
  ]) {
    expect(read(base + "&modal2=" + modal + "&modal3=" + sceneLink)).toEqual(
      read(base),
    );
  }
  expect(read("tab=items&modal1=editfact|lens")).toEqual({
    tab: "Items & Facts",
  });
  expect(read("tab=items&modal1=edititem|gone")).toEqual({
    tab: "Items & Facts",
  });
  expect(
    read(
      "tab=map&modal1=" +
        sceneLink +
        "&modal2=editaction|" +
        draft.scenes[1].id +
        "|0",
    ).detail,
  ).toBeUndefined();
});

test("editor links round trip without carrying old layers or draft fields", () => {
  for (const query of [
    base,
    "tab=items&modal1=editfact|lit",
    base + "&modal2=" + sceneLink,
    base + "&modal2=editroute|" + scene.id + "|0",
    "tab=map&modal1=" + sceneLink + "&modal2=editaction|" + scene.id + "|0",
    "tab=map&modal1=" +
      sceneLink +
      "|map|" +
      piece.id +
      "&modal2=edititem|lens",
    base + "&modal2=editinspect|" + scene.id + "|" + piece.id,
  ]) {
    const url = editorURL(
      new URL("https://example.org/edit?modal9=old&keep=1#here"),
      read(query),
    );
    expect([...url.searchParams]).toEqual([
      ...new URLSearchParams("keep=1&" + query),
    ]);
    expect(url.hash).toBe("#here");
  }
});
