import type { Metadata } from "next";
import { HostHome } from "./host";

export const metadata: Metadata = { title: "Host tools" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function Page() {
  return <HostHome />;
}
