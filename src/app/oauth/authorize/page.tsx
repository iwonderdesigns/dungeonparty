import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { authorizeParams, issuer } from "../../../mcp/oauth";
import Consent from "./consent";
import "../../adventures/workshop.css";
export const metadata = { title: "Connect an agent" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const origin = issuer((await headers()).get("host"));
  if (!origin) notFound();
  let query: string;
  try {
    query = new URLSearchParams(
      authorizeParams(origin, new URLSearchParams(await searchParams)),
    ).toString();
  } catch {
    notFound();
  }
  return <Consent query={query} />;
}
