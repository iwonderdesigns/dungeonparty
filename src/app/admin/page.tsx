import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { roomsEnabled } from "../../server/rooms";
import Studio from "./studio";

export default async function Admin() {
  if (
    !roomsEnabled() ||
    "http://" + (await headers()).get("host") !== process.env.APP_ORIGIN
  )
    notFound();
  return <Studio />;
}
