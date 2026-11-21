import type { Metadata } from "next";
import { NewEvent } from "../../../event-form";

export const metadata: Metadata = { title: "New event" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function Page() {
  return <NewEvent />;
}
