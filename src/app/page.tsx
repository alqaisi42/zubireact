import { redirect } from "next/navigation";

export default function Home() {
  // Always show the sign-in page first
  redirect("/sign-in");
}
