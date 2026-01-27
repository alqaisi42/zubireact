import { NextResponse } from "next/server";
import { loginUser } from "@/application/usecases/login";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { email, password } = body ?? {};

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 },
      );
    }

    const user = await loginUser(email);

    if (!user) {
      return NextResponse.json(
        { error: "Email not found" },
        { status: 404 },
      );
    }

    // Mirror the simple AppSmith logic: password must equal "123123"
    if (password !== "123123") {
      return NextResponse.json(
        { error: "Invalid password" },
        { status: 401 },
      );
    }

    // For now we just return the user. You can integrate JWT / cookies later.
    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    console.error("Login error", error);
    return NextResponse.json(
      { error: "Unexpected server error." },
      { status: 500 },
    );
  }
}

