import type { Metadata } from "next";
import { Admin } from "./admin";

export const metadata: Metadata = { title: "Admin" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function AdminPage() {
  return <Admin />;
}
