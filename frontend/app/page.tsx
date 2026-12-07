import { Landing } from "./_landing/landing";

/** `/`: the landing page for signed-out visitors; signed-in people go on to Discover (ux.md §14.1). */
export default function Home() {
  return <Landing />;
}
