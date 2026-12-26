import { notFound } from "next/navigation";
import { workshopOrigin } from "../../server/workshop-origin";
import Studio from "./studio";

export const metadata = { title: "Staff tools" };
export default async function Admin() {
  const workshop = await workshopOrigin();
  if (!workshop?.staff || workshop.alias) notFound();
  return <Studio />;
}
