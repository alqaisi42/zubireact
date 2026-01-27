import { NextResponse } from "next/server";
import { deleteMatterById, addOrUpdateMatter } from "@/application/usecases/matters";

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

    await deleteMatterById(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/matters/[id] error", error);
    return NextResponse.json(
      { error: "Failed to delete matter" },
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
    const { name, code, clientId } = body ?? {};

    if (!name || !code || !clientId) {
      return NextResponse.json(
        { error: "Name, code, and client are required" },
        { status: 400 },
      );
    }

    const result = await addOrUpdateMatter({ id, name, code, clientId });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Failed to update matter" },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, matterId: result.matterId });
  } catch (error) {
    console.error("PUT /api/matters/[id] error", error);
    return NextResponse.json(
      { error: "Failed to update matter" },
      { status: 500 },
    );
  }
}
