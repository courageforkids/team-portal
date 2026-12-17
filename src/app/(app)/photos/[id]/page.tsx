import { redirect } from "next/navigation";

/** Turned off Dec 2026. Posts are still saved in the database; restore this page from git history to bring it back. */
export default function Page() {
  redirect("/");
}
