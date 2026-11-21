import type { Metadata } from "next";
import { CircleDetailPage } from "./circle";

export const metadata: Metadata = { title: "Circle" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function CirclePage() {
  return <CircleDetailPage />;
}
