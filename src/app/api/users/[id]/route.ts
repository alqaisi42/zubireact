import { NextResponse } from "next/server";
import { deleteUserById, updateUser } from "@/application/usecases/users";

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

    await deleteUserById(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/users/[id] error", error);
    return NextResponse.json(
      { error: "Failed to delete user" },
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
      displayName,
      username,
      costPerTimeUnit,
      email,
      isSuperAdmin,
      isActive,
      password,
    } = body ?? {};

    if (
      !displayName ||
      !username ||
      costPerTimeUnit === undefined ||
      !email
    ) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    const user = await updateUser({
      id,
      displayName,
      username,
      costPerTimeUnit: Number(costPerTimeUnit),
      email,
      isSuperAdmin: Boolean(isSuperAdmin),
      isActive: Boolean(isActive),
      ...(password != null && String(password).trim() !== ""
        ? { password: String(password).trim() }
        : {}),
    });

    return NextResponse.json({ user });
  } catch (error) {
    console.error("PUT /api/users/[id] error", error);
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 },
    );
  }
}
