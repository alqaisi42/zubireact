import { NextResponse } from "next/server";
import { getMatters, addOrUpdateMatter } from "@/application/usecases/matters";

export async function GET() {
  try {
    const matters = await getMatters();
    return NextResponse.json({ matters });
  } catch (error) {
    console.error("GET /api/matters error", error);
    return NextResponse.json(
      { error: "Failed to load matters" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, code, clientId } = body ?? {};

    if (!name || !code || !clientId) {
      return NextResponse.json(
        { error: "Name, code, and client are required" },
        { status: 400 },
      );
    }

    const result = await addOrUpdateMatter({ name, code, clientId });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Failed to create matter" },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, matterId: result.matterId });
  } catch (error) {
    console.error("POST /api/matters error", error);
    return NextResponse.json(
      { error: "Failed to create matter" },
      { status: 500 },
    );
  }
}
