import { NextResponse } from "next/server";
import { deleteMatterRating, upsertMatterRating } from "@/application/usecases/ratings";

type RouteContext = {
  params: Promise<{
    userId: string;
    matterId: string;
  }>;
};

export async function DELETE(_req: Request, context: RouteContext) {
  try {
    const { userId: userIdParam, matterId: matterIdParam } = await context.params;
    const userId = Number(userIdParam);
    const matterId = Number(matterIdParam);

    if (!userId || Number.isNaN(userId) || !matterId || Number.isNaN(matterId)) {
      return NextResponse.json({ error: "Invalid userId or matterId" }, { status: 400 });
    }

    await deleteMatterRating(userId, matterId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/ratings/[userId]/[matterId] error", error);
    return NextResponse.json(
      { error: "Failed to delete rating" },
      { status: 500 },
    );
  }
}

export async function PUT(req: Request, context: RouteContext) {
  try {
    const { userId: userIdParam, matterId: matterIdParam } = await context.params;
    const userId = Number(userIdParam);
    const matterId = Number(matterIdParam);

    if (!userId || Number.isNaN(userId) || !matterId || Number.isNaN(matterId)) {
      return NextResponse.json({ error: "Invalid userId or matterId" }, { status: 400 });
    }

    const body = await req.json();
    const { hourlyRating } = body ?? {};

    if (hourlyRating === undefined || hourlyRating === null) {
      return NextResponse.json(
        { error: "Hourly Rating is required" },
        { status: 400 },
      );
    }

    const hourlyRatingValue = Number(hourlyRating);
    if (Number.isNaN(hourlyRatingValue)) {
      return NextResponse.json(
        { error: "Hourly Rating must be a valid number" },
        { status: 400 },
      );
    }

    console.log(`[API] Updating MatterRating: userId=${userId}, matterId=${matterId}, hourlyRating=${hourlyRatingValue}`);
    await upsertMatterRating(userId, matterId, hourlyRatingValue);
    console.log(`[API] Successfully updated MatterRating`);
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error("PUT /api/ratings/[userId]/[matterId] error", error);
    const errorMessage = error?.message || "Failed to update rating";
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 },
    );
  }
}
