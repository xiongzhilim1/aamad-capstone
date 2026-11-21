import type { Metadata } from "next";
import { Onboarding } from "./onboarding";

export const metadata: Metadata = { title: "Getting started" };
export const instant = false; // data loads in the browser behind the sign-in gate

export default function OnboardingPage() {
  return <Onboarding />;
}
