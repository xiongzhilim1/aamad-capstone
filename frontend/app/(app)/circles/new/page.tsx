import type { Metadata } from "next";
import { NewCirclePage } from "./new-circle";

export const metadata: Metadata = { title: "New circle" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function Page() {
  return <NewCirclePage />;
}
