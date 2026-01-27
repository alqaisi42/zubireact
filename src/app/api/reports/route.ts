import { NextResponse } from "next/server";
import {
  getTimesheetReport,
  getReportSummary,
  checkDuplicateInvoice,
  addInvoice,
  getInvoices,
  type ReportFilters,
} from "@/application/usecases/reports";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");

    if (type === "summary") {
      const filters: ReportFilters = {
        clientsList: searchParams.get("clientsList")
          ? searchParams.get("clientsList")!.split(",").map(Number)
          : undefined,
        usersList: searchParams.get("usersList")
          ? searchParams.get("usersList")!.split(",").map(Number)
          : undefined,
        groupsList: searchParams.get("groupsList")
          ? searchParams.get("groupsList")!.split(",").map(Number)
          : undefined,
        mattersList: searchParams.get("mattersList")
          ? searchParams.get("mattersList")!.split(",").map(Number)
          : undefined,
        activitiesList: searchParams.get("activitiesList")
          ? searchParams.get("activitiesList")!.split(",").map(Number)
          : undefined,
        clientStatus: searchParams.get("clientStatus")
          ? Number(searchParams.get("clientStatus"))
          : null,
        timeSheetStatus: searchParams.get("timeSheetStatus")
          ? Number(searchParams.get("timeSheetStatus"))
          : null,
        billingStatus: searchParams.get("billingStatus")
          ? Number(searchParams.get("billingStatus"))
          : null,
        matterStatus: searchParams.get("matterStatus")
          ? Number(searchParams.get("matterStatus"))
          : null,
        dateFrom: searchParams.get("dateFrom") || null,
        dateTo: searchParams.get("dateTo") || null,
        fullPeriod: searchParams.get("fullPeriod") === "true",
        paymentType: searchParams.get("paymentType")
          ? Number(searchParams.get("paymentType"))
          : null,
      };

      const summary = await getReportSummary(filters);
      return NextResponse.json({ summary });
    }

    if (type === "invoices") {
      const invoiceNumber = searchParams.get("invoiceNumber") || undefined;
      const clientName = searchParams.get("clientName") || undefined;
      const date = searchParams.get("date") || undefined;

      const invoices = await getInvoices(invoiceNumber, clientName, date);
      return NextResponse.json({ invoices });
    }

    // Default: get timesheet report
    const filters: ReportFilters = {
      clientsList: searchParams.get("clientsList")
        ? searchParams.get("clientsList")!.split(",").map(Number)
        : undefined,
      usersList: searchParams.get("usersList")
        ? searchParams.get("usersList")!.split(",").map(Number)
        : undefined,
      groupsList: searchParams.get("groupsList")
        ? searchParams.get("groupsList")!.split(",").map(Number)
        : undefined,
      mattersList: searchParams.get("mattersList")
        ? searchParams.get("mattersList")!.split(",").map(Number)
        : undefined,
      activitiesList: searchParams.get("activitiesList")
        ? searchParams.get("activitiesList")!.split(",").map(Number)
        : undefined,
      clientStatus: searchParams.get("clientStatus")
        ? Number(searchParams.get("clientStatus"))
        : null,
      timeSheetStatus: searchParams.get("timeSheetStatus")
        ? Number(searchParams.get("timeSheetStatus"))
        : null,
      billingStatus: searchParams.get("billingStatus")
        ? Number(searchParams.get("billingStatus"))
        : null,
      matterStatus: searchParams.get("matterStatus")
        ? Number(searchParams.get("matterStatus"))
        : null,
      dateFrom: searchParams.get("dateFrom") || null,
      dateTo: searchParams.get("dateTo") || null,
      fullPeriod: searchParams.get("fullPeriod") === "true",
      paymentType: searchParams.get("paymentType")
        ? Number(searchParams.get("paymentType"))
        : null,
    };

    const report = await getTimesheetReport(filters);
    return NextResponse.json({ report });
  } catch (error) {
    console.error("GET /api/reports error", error);
    return NextResponse.json(
      { error: "Failed to load report" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { type } = body;

    if (type === "checkDuplicate") {
      const {
        invoiceNumber,
        invoiceDate,
        invoiceMatterId,
        invoiceClientId,
        timesheetIds,
      } = body;

      if (
        !invoiceNumber ||
        !invoiceDate ||
        !invoiceMatterId ||
        !invoiceClientId ||
        !timesheetIds ||
        !Array.isArray(timesheetIds)
      ) {
        return NextResponse.json(
          { error: "Missing required fields" },
          { status: 400 },
        );
      }

      const isDuplicate = await checkDuplicateInvoice(
        invoiceNumber,
        invoiceDate,
        Number(invoiceMatterId),
        Number(invoiceClientId),
        timesheetIds.map(Number),
      );

      return NextResponse.json({ isDuplicate });
    }

    if (type === "addInvoice") {
      const {
        invoiceNumber,
        invoiceDate,
        invoiceMatterId,
        invoiceClientId,
        timesheetIds,
        totalAmount,
      } = body;

      if (
        !invoiceNumber ||
        !invoiceDate ||
        !invoiceMatterId ||
        !invoiceClientId ||
        !timesheetIds ||
        !Array.isArray(timesheetIds) ||
        totalAmount === undefined
      ) {
        return NextResponse.json(
          { error: "Missing required fields" },
          { status: 400 },
        );
      }

      const invoiceId = await addInvoice(
        invoiceNumber,
        invoiceDate,
        Number(invoiceMatterId),
        Number(invoiceClientId),
        timesheetIds.map(Number),
        Number(totalAmount),
      );

      if (invoiceId === 0) {
        return NextResponse.json(
          { error: "Failed to add invoice" },
          { status: 500 },
        );
      }

      return NextResponse.json({ invoiceId });
    }

    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  } catch (error) {
    console.error("POST /api/reports error", error);
    return NextResponse.json(
      { error: "Failed to process request" },
      { status: 500 },
    );
  }
}
