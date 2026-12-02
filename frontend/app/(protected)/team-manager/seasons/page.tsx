import type { Metadata } from "next";
import { SeasonsDashboardClient } from "./SeasonsDashboardClient";

export const metadata: Metadata = {
  title: "Team Season Dashboard | RIDSS",
  description: "Team Manager season progression, race wins, podiums, and multi-season comparison.",
};

export default function TeamManagerSeasonsPage() {
  return <SeasonsDashboardClient />;
}
