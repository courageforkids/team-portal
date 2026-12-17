import {
  Home, CheckSquare, CalendarDays, Megaphone, FolderKanban, Users, BookOpen, LayoutDashboard, ListChecks, Inbox,
  BarChart3, ShieldCheck, Settings, Building2, MessagesSquare, HeartHandshake, NotebookPen, Vote, PartyPopper, FileBarChart, HandCoins, FileClock, Sparkles, HandHeart, LayoutGrid, Images, Trophy, Gift, type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; badgeKey?: "reviews" | "notifications" | "messages" | "hours" | "drafts" | "tasks" };
export type NavGroups = { main: NavItem[]; admin: NavItem[] };

export function navFor(role: "admin" | "leader" | "volunteer", canReview: boolean, canDonations = false, academy = false): NavGroups {
  const main: NavItem[] = [
    { href: "/", label: "Home", icon: Home },
    { href: "/tasks", label: "My tasks", icon: CheckSquare, badgeKey: "tasks" },
    { href: "/messages", label: "Chat", icon: MessagesSquare, badgeKey: "messages" },
    { href: "/calendar", label: "Calendar", icon: CalendarDays },
    { href: "/volunteer", label: "Volunteer", icon: HeartHandshake, badgeKey: role === "admin" ? "hours" : undefined },
    { href: "/announcements", label: "Announcements", icon: Megaphone },
    { href: "/meetings", label: "Meetings", icon: NotebookPen },
    { href: "/polls", label: "Polls", icon: Vote },
    { href: "/shoutouts", label: "Shout-outs", icon: PartyPopper },
    { href: "/santa", label: "Secret Santa", icon: Gift },
    { href: "/photos", label: "Photos", icon: Images },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  ];
  if (academy) main.splice(1, 0, { href: "/academy", label: "Courage Academy", icon: Sparkles });
  if (role !== "volunteer") main.push({ href: "/projects", label: "Projects", icon: FolderKanban }, { href: "/departments", label: "Departments", icon: Building2 });
  main.push({ href: "/team", label: "Team", icon: Users }, { href: "/resources", label: "Resources", icon: BookOpen });
  if (canDonations && role !== "admin") main.push({ href: "/donations", label: "Donations", icon: HandCoins });
  const admin: NavItem[] = [];
  if (role === "admin") {
    admin.push(
      { href: "/admin/hq", label: "Courage HQ", icon: LayoutGrid },
      { href: "/admin", label: "Command center", icon: LayoutDashboard },
      { href: "/tasks/all", label: "All tasks", icon: ListChecks },
      { href: "/drafts", label: "Drafts", icon: FileClock, badgeKey: "drafts" },
      { href: "/review", label: "Review center", icon: Inbox, badgeKey: "reviews" },
      { href: "/admin/performance", label: "Performance", icon: BarChart3 },
      { href: "/donations", label: "Donations", icon: HandCoins },
      { href: "/admin/promises", label: "What we promised", icon: HandHeart },
      { href: "/admin/reports", label: "Monthly report", icon: FileBarChart },
      { href: "/admin/accountability", label: "Accountability", icon: ShieldCheck },
      { href: "/settings", label: "Settings", icon: Settings },
    );
  } else if (canReview) {
    admin.push({ href: "/review", label: "Review center", icon: Inbox, badgeKey: "reviews" });
  }
  return { main, admin };
}
