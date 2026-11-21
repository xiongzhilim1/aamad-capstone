import type { Metadata } from "next";
import { Events } from "./events";

export const metadata: Metadata = { title: "Events" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function EventsPage() {
  return <Events />;
}
