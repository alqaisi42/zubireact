import { NextResponse } from "next/server";
import {
  createUser,
  getUsers,
  type CreateUserInput,
} from "@/application/usecases/users";

export async function GET() {
  try {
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
      !body.email
    ) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    const user = await createUser({
      displayName: body.displayName,
      username: body.username,
      costPerTimeUnit: Number(body.costPerTimeUnit),
      email: body.email,
      isSuperAdmin: Boolean(body.isSuperAdmin),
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

