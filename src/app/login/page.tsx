import { notFound, redirect } from "next/navigation";
import { workshopOrigin } from "../../server/workshop-origin";
import Workshop from "../adventures/workshop";

export const metadata = { title: "Sign in" };
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const workshop = await workshopOrigin();
  if (!workshop) notFound();
  if (workshop.alias)
    redirect(
      workshop.origin +
        "/login" +
        ((await searchParams).reset === "1" ? "?reset=1" : ""),
    );
  return <Workshop mode="list" />;
}
