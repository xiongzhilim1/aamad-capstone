import type { Metadata } from "next";
import { Discover } from "./discover";

export const metadata: Metadata = { title: "Discover" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function DiscoverPage() {
  return <Discover />;
}
