import { NextResponse } from "next/server";
import { deleteTimeSheetById, updateTimeSheet, getTimeSheetById } from "@/application/usecases/timesheets";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function GET(_req: Request, context: RouteContext) {
  try {
    const { id: idParam } = await context.params;
    const id = Number(idParam);
    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const timesheet = await getTimeSheetById(id);
    return NextResponse.json({ timesheet });
  } catch (error) {
    console.error("GET /api/timesheets/[id] error", error);
    return NextResponse.json(
      { error: "Failed to get timesheet" },
      { status: 500 },
    );
  }
}

export async function DELETE(_req: Request, context: RouteContext) {
  try {
    const { id: idParam } = await context.params;
    const id = Number(idParam);
    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    await deleteTimeSheetById(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/timesheets/[id] error", error);
    return NextResponse.json(
      { error: "Failed to delete timesheet" },
      { status: 500 },
    );
  }
}

export async function PUT(req: Request, context: RouteContext) {
  try {
    const { id: idParam } = await context.params;
    const id = Number(idParam);
    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const body = await req.json();
    const {
      date,
      clientId,
      matterId,
      activityId,
      timeDuration,
      hours,
      cost,
      timeSheetStatusId,
      comments,
      userId,
      active,
      attName,
      billingStatusId,
    } = body ?? {};

    if (!date || !userId) {
      return NextResponse.json(
        { error: "Date and User are required" },
        { status: 400 },
      );
    }

    // Activity ID is required but can be 0 (as per old code)
    // Check if activityId is null or undefined, but allow 0
    if (activityId === null || activityId === undefined) {
      return NextResponse.json(
        { error: "Activity is required" },
        { status: 400 },
      );
    }

    // Convert date format if needed (from datetime-local to SQL Server format)
    let formattedDate = date;
    if (date.includes("T")) {
      // Convert from "YYYY-MM-DDTHH:mm" to "YYYY-MM-DD HH:mm:ss"
      formattedDate = date.replace("T", " ") + ":00";
    }

    await updateTimeSheet({
      id,
      date: formattedDate,
      clientId: clientId ? Number(clientId) : null,
      matterId: matterId ? Number(matterId) : null,
      activityId: Number(activityId), // Required field, must have value
      timeDuration: Number(timeDuration) || 0,
      hours: Number(hours) || 0,
      cost: Number(cost) || 0,
      timeSheetStatusId: timeSheetStatusId ? Number(timeSheetStatusId) : null,
      comments: comments || null,
      userId: Number(userId),
      active: Boolean(active),
      attName: attName || null,
      billingStatusId: billingStatusId ? Number(billingStatusId) : null,
    });

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error("PUT /api/timesheets/[id] error", error);
    const errorMessage = error?.message || "Failed to update timesheet";
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 },
    );
  }
}
