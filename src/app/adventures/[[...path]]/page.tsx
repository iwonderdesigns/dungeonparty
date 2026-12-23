import { notFound, redirect } from "next/navigation";
import { workshopOrigin } from "../../../server/workshop-origin";
import Workshop from "../workshop";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const workshop = await workshopOrigin();
  if (!workshop) notFound();
  const { path = [] } = await params;
  if (workshop.alias)
    redirect(
      [workshop.origin, "adventures", ...path.map(encodeURIComponent)].join(
        "/",
      ),
    );
  return (
    <Workshop
      key={path.join("/")}
      id={path.length === 2 ? path[0] : undefined}
      mode={path.at(-1) ?? "list"}
    />
  );
}
