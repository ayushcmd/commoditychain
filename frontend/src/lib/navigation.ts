export const NAV_GROUPS = [
  { label: "Markets", items: [
    { label: "Dashboard", href: "/" }, { label: "Explorer", href: "/explorer" },
    { label: "Map", href: "/map" }, { label: "Correlation", href: "/correlation" },
  ] },
  { label: "Tools", items: [
    { label: "Converter", href: "/converter" }, { label: "Watchlist", href: "/watchlist" },
    { label: "Alerts", href: "/alerts" }, { label: "Export", href: "/export" }, { label: "Reports", href: "/reports" },
  ] },
  { label: "Intelligence", items: [
    { label: "Calendar", href: "/calendar" }, { label: "News", href: "/news" }, { label: "Learn", href: "/learn" },
    { label: "Analyst", href: "/analyst" }, { label: "Simulator", href: "/simulator" },
    { label: "India", href: "/india" }, { label: "About", href: "/about" },
  ] },
];
export function isActiveRoute(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
export function currentRoute(pathname: string) {
  return NAV_GROUPS.flatMap(g => g.items).find(i => isActiveRoute(i.href, pathname));
}
