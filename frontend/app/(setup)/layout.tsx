import { SignedIn } from "@/components/signed-in";

// Every screen here waits for the session and loads its data in the browser, so the
// server render stops at the sign-in gate. Opt out of instant-navigation validation.
export const instant = false;

export default function SetupLayout({ children }: LayoutProps<"/">) {
  return <SignedIn>{children}</SignedIn>;
}
