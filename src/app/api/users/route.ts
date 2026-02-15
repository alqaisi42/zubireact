import { NextResponse } from "next/server";
import {
  createUser,
  getUsers,
  getUserLevels,
  updateUserRole,
  type CreateUserInput,
  type UpdateUserRoleInput,
} from "@/application/usecases/users";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");

    if (type === "userLevels") {
      const userLevels = await getUserLevels();
      return NextResponse.json({ userLevels });
    }

    const users = await getUsers();
    return NextResponse.json({ users });
  } catch (error) {
    console.error("GET /api/users error", error);
    return NextResponse.json(
      { error: "Failed to load users" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<CreateUserInput>;

    if (
      !body.displayName ||
      !body.username ||
      body.costPerTimeUnit === undefined ||
      !body.email ||
      !body.password
    ) {
      return NextResponse.json(
        { error: "Missing required fields (including password)" },
        { status: 400 },
      );
    }

    const user = await createUser({
      displayName: body.displayName,
      username: body.username,
      costPerTimeUnit: Number(body.costPerTimeUnit),
      email: body.email,
      isSuperAdmin: Boolean(body.isSuperAdmin),
      password: body.password,
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    console.error("POST /api/users error", error);
    return NextResponse.json(
      { error: "Failed to create user" },
      { status: 500 },
    );
  }
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as Partial<UpdateUserRoleInput>;
    const { type } = body as any;

    if (type === "updateRole") {
      const { id, userLevelId, isSuperAdmin } = body as UpdateUserRoleInput;

      if (!id || userLevelId === undefined || isSuperAdmin === undefined) {
        return NextResponse.json(
          { error: "Missing required fields: id, userLevelId, isSuperAdmin" },
          { status: 400 },
        );
      }

      const user = await updateUserRole({
        id: Number(id),
        userLevelId: userLevelId !== null ? Number(userLevelId) : null,
        isSuperAdmin: Boolean(isSuperAdmin),
      });

      return NextResponse.json({ user });
    }

    return NextResponse.json(
      { error: "Invalid request type" },
      { status: 400 },
    );
  } catch (error) {
    console.error("PUT /api/users error", error);
    return NextResponse.json(
      { error: "Failed to update user role" },
      { status: 500 },
    );
  }
}

