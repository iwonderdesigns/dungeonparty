import { notFound, redirect } from "next/navigation";
import { workshopOrigin } from "../../../server/workshop-origin";
import { issuer } from "../../../mcp/oauth";
import Workshop from "../workshop";
const titles: Record<string, string> = {
  new: "New adventure",
  edit: "Edit adventure",
  preview: "Rehearse",
  host: "Host",
};
export async function generateMetadata({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  return {
    title: titles[(await params).path?.at(-1) ?? ""] ?? "My adventures",
  };
}
export default async function Page({
  params,
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  params: Promise<{ path?: string[] }>;
}) {
  const workshop = await workshopOrigin();
  if (!workshop) notFound();
  const { path = [] } = await params;
  if (workshop.alias) {
    const url = new URL(
      [workshop.origin, "adventures", ...path.map(encodeURIComponent)].join(
        "/",
      ),
    );
    if (path[1] === "edit") {
      for (const [key, value] of Object.entries(await searchParams)) {
        if (
          (key === "tab" || /^modal[1-4]$/.test(key)) &&
          typeof value === "string"
        )
          url.searchParams.set(key, value);
      }
    }
    redirect(url.href);
  }
  return (
    <Workshop
      agents={!!issuer(new URL(workshop.origin).host)}
      key={path.join("/")}
      id={path.length === 2 ? path[0] : undefined}
      mode={path.at(-1) ?? "list"}
    />
  );
}
