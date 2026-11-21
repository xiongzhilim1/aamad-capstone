import type { Metadata } from "next";
import { EventPage } from "./event";

export const metadata: Metadata = { title: "Event" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function EventDetailPage() {
  return <EventPage />;
}
