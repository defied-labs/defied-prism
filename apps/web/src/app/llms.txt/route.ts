import { LLMS_HEADERS, llmsIndex } from "@/lib/llms";

export const revalidate = false;

export function GET() {
  return new Response(llmsIndex(), { headers: LLMS_HEADERS });
}
