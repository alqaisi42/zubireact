import { NextResponse } from "next/server";
import {
  getAttorneys,
  getClientsForRating,
  getMattersForRating,
  getMatterRatings,
  upsertMatterRating,
} from "@/application/usecases/ratings";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const clientId = searchParams.get("clientId");

    if (type === "attorneys") {
      const attorneys = await getAttorneys();
      return NextResponse.json({ attorneys });
    }
    if (type === "clients") {
      const clients = await getClientsForRating();
      return NextResponse.json({ clients });
    }
    if (type === "matters") {
      const clientIdNum = clientId ? Number(clientId) : null;
      const matters = await getMattersForRating(clientIdNum);
      return NextResponse.json({ matters });
    }

    const matterId = searchParams.get("matterId");
    const userId = searchParams.get("userId");

    if (!matterId) {
      return NextResponse.json({ ratings: [] });
    }

    const ratings = await getMatterRatings(
      Number(matterId),
      userId ? Number(userId) : null,
    );
    return NextResponse.json({ ratings });
  } catch (error) {
    console.error("GET /api/ratings error", error);
    return NextResponse.json(
      { error: "Failed to load ratings" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { userId, matterId, hourlyRating } = body ?? {};

    if (!userId || !matterId || hourlyRating === undefined) {
      return NextResponse.json(
        { error: "User, Matter, and Hourly Rating are required" },
        { status: 400 },
      );
    }

    await upsertMatterRating(Number(userId), Number(matterId), Number(hourlyRating));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/ratings error", error);
    return NextResponse.json(
      { error: "Failed to save rating" },
      { status: 500 },
    );
  }
}
