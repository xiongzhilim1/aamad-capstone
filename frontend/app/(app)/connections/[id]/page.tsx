import type { Metadata } from "next";
import { ConnectionDetail } from "./connection";

export const metadata: Metadata = { title: "Connection" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function ConnectionPage() {
  return <ConnectionDetail />;
}
