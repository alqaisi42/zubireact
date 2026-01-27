import { NextResponse } from "next/server";
import {
  getTimeSheets,
  createTimeSheet,
  getActivities,
  getTimeSheetStatuses,
  getBillingStatuses,
  getUserCostById,
  getTimeSheetsForApproval,
  approveTimeSheets,
} from "@/application/usecases/timesheets";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");

    if (type === "activities") {
      const activities = await getActivities();
      return NextResponse.json({ activities });
    }
    if (type === "timeSheetStatuses") {
      const statuses = await getTimeSheetStatuses();
      return NextResponse.json({ timeSheetStatuses: statuses });
    }
    if (type === "billingStatuses") {
      const statuses = await getBillingStatuses();
      return NextResponse.json({ billingStatuses: statuses });
    }
    if (type === "userCost") {
      const userId = searchParams.get("userId");
      if (!userId) {
        return NextResponse.json(
          { error: "User ID is required" },
          { status: 400 },
        );
      }
      const cost = await getUserCostById(Number(userId));
      return NextResponse.json({ cost });
    }
    if (type === "forApproval") {
      // For approval query, only use Matter and Attorney filters (not Client)
      const userId = searchParams.get("userId");
      const matterId = searchParams.get("matterId");
      const dateFrom = searchParams.get("dateFrom");
      const dateTo = searchParams.get("dateTo");
      const fullPeriod = searchParams.get("fullPeriod") === "true";

      const timesheets = await getTimeSheetsForApproval({
        userId: userId ? Number(userId) : null,
        matterId: matterId ? Number(matterId) : null,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        fullPeriod,
        // Note: Client filter is intentionally NOT used for approval query
      });
      return NextResponse.json({ timesheets });
    }

    const userId = searchParams.get("userId");
    const clientId = searchParams.get("clientId");
    const matterId = searchParams.get("matterId");
    const timeSheetStatusId = searchParams.get("timeSheetStatusId");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const fullPeriod = searchParams.get("fullPeriod") === "true";
    const page = Number(searchParams.get("page") || "1");
    const pageSize = Number(searchParams.get("pageSize") || "50");

    const { timesheets, total } = await getTimeSheets(
      {
        userId: userId ? Number(userId) : null,
        clientId: clientId ? Number(clientId) : null,
        matterId: matterId ? Number(matterId) : null,
        timeSheetStatusId: timeSheetStatusId ? Number(timeSheetStatusId) : null,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        fullPeriod,
      },
      page,
      pageSize,
    );

    return NextResponse.json({ timesheets, total });
  } catch (error) {
    console.error("GET /api/timesheets error", error);
    return NextResponse.json(
      { error: "Failed to load timesheets" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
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

    if (!activityId) {
      return NextResponse.json(
        { error: "Activity ID is required" },
        { status: 400 },
      );
    }

    const timesheet = await createTimeSheet({
      date,
      clientId: clientId || null,
      matterId: matterId || null,
      activityId: Number(activityId), // Required field, must have value
      timeDuration: Number(timeDuration) || 0,
      hours: Number(hours) || 0,
      cost: Number(cost) || 0,
      timeSheetStatusId: timeSheetStatusId || null,
      comments: comments || null,
      userId: Number(userId),
      active: Boolean(active),
      attName: attName || null,
      billingStatusId: billingStatusId || null,
    });

    return NextResponse.json({ timesheet });
  } catch (error) {
    console.error("POST /api/timesheets error", error);
    return NextResponse.json(
      { error: "Failed to create timesheet" },
      { status: 500 },
    );
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const { ids } = body ?? {};

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: "TimeSheet IDs are required" },
        { status: 400 },
      );
    }

    await approveTimeSheets(ids.map((id: any) => Number(id)));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PUT /api/timesheets (approve) error", error);
    return NextResponse.json(
      { error: "Failed to approve timesheets" },
      { status: 500 },
    );
  }
}

