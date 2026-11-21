import type { Metadata } from "next";
import { Circles } from "./circles";

export const metadata: Metadata = { title: "Circles" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function CirclesPage() {
  return <Circles />;
}
