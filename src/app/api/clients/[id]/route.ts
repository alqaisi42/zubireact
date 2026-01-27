import { NextResponse } from "next/server";
import { deleteClientById, addOrUpdateClient } from "@/application/usecases/clients";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function DELETE(_req: Request, context: RouteContext) {
  try {
    const { id: idParam } = await context.params;
    const id = Number(idParam);
    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    await deleteClientById(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/clients/[id] error", error);
    return NextResponse.json(
      { error: "Failed to delete client" },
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
      id,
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
        { error: result.error || "Failed to update client" },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, clientId: result.clientId });
  } catch (error) {
    console.error("PUT /api/clients/[id] error", error);
    return NextResponse.json(
      { error: "Failed to update client" },
      { status: 500 },
    );
  }
}
