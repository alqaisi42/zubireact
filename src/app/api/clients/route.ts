import { NextResponse } from "next/server";
import {
  getClients,
  addOrUpdateClient,
  getClientStatuses,
  getCurrencies,
  getPaymentsTypes,
} from "@/application/usecases/clients";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");

    if (type === "statuses") {
      const statuses = await getClientStatuses();
      return NextResponse.json({ statuses });
    }
    if (type === "currencies") {
      const currencies = await getCurrencies();
      return NextResponse.json({ currencies });
    }
    if (type === "paymentsTypes") {
      const paymentsTypes = await getPaymentsTypes();
      return NextResponse.json({ paymentsTypes });
    }

    const clients = await getClients();
    return NextResponse.json({ clients });
  } catch (error) {
    console.error("GET /api/clients error", error);
    return NextResponse.json(
      { error: "Failed to load clients" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      clientName,
      clientCode,
      clientStatusId,
      clientContactPerson,
      clientContactPersonMobile,
      clientContactPersonEmail,
      clientAddress,
      clientTelephone,
      clientFax,
      paymentsTypeId,
      currencyId,
      contractValue,
    } = body ?? {};

    if (!clientName) {
      return NextResponse.json(
        { error: "Client name is required" },
        { status: 400 },
      );
    }

    const result = await addOrUpdateClient({
      clientName: clientName.trim(),
      clientCode: clientCode?.trim() || null,
      clientStatusId: clientStatusId || null,
      clientContactPerson: clientContactPerson?.trim() || null,
      clientContactPersonMobile: clientContactPersonMobile?.trim() || null,
      clientContactPersonEmail: clientContactPersonEmail?.trim() || null,
      clientAddress: clientAddress?.trim() || null,
      clientTelephone: clientTelephone?.trim() || null,
      clientFax: clientFax?.trim() || null,
      paymentsTypeId: paymentsTypeId || null,
      currencyId: currencyId || null,
      contractValue: Number(contractValue) || 0,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Failed to create client" },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, clientId: result.clientId });
  } catch (error) {
    console.error("POST /api/clients error", error);
    return NextResponse.json(
      { error: "Failed to create client" },
      { status: 500 },
    );
  }
}
