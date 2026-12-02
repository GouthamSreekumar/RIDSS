import { redirect } from "next/navigation";

export default function LegacySeasonComparisonRedirect() {
  redirect("/team-manager/seasons");
}
