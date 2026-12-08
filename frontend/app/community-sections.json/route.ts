import { connection } from "next/server";
import { listCommunitySections } from "@/lib/api";

const TYPE = "application/json; charset=utf-8";

export async function GET() {
  await connection();
  const sections = await listCommunitySections({ fresh: true });
  return new Response(JSON.stringify(sections), {
    headers: {
      "Content-Type": TYPE,
      "Cache-Control":
        sections.length > 0 ? "public, max-age=60, s-maxage=60" : "public, max-age=30",
    },
  });
}
