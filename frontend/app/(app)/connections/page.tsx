import type { Metadata } from "next";
import { Connections } from "./connections";

export const metadata: Metadata = { title: "Connections" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function ConnectionsPage() {
  return <Connections />;
}
