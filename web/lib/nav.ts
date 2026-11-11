import {
  BarChart3, Bot, CalendarDays, CheckCircle2, Clapperboard, FileText, LayoutGrid, Lightbulb, Plug, Settings,
} from "lucide-react";

export const NAV = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/agent", label: "AI Agent Studio", icon: Bot },
  { href: "/opportunities", label: "Content Opportunities", icon: Lightbulb },
  { href: "/scripts", label: "Script Studio", icon: FileText },
  { href: "/videos", label: "Video Studio", icon: Clapperboard },
  { href: "/approvals", label: "Approval Queue", icon: CheckCircle2 },
  { href: "/calendar", label: "Publishing Calendar", icon: CalendarDays },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/integrations", label: "Integrations", icon: Plug },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function breadcrumbs(pathname: string) {
  const item = NAV.find((n) => n.href !== "/" && isActive(pathname, n.href));
  if (!item) return [{ href: "/", label: "Overview" }];
  const crumbs: { href: string; label: string }[] = [{ href: item.href, label: item.label }];
  if (pathname !== item.href) crumbs.push({ href: pathname, label: "Detail" });
  return crumbs;
}
