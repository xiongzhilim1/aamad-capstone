import type { Metadata } from "next";
import { Profile } from "./profile";

export const metadata: Metadata = { title: "Profile" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function ProfilePage() {
  return <Profile />;
}
