"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "@/hooks/useTheme";
import { NAV_GROUPS, currentRoute } from "@/lib/navigation";

interface TopbarProps {
  title: string;
  subtitle?: string;
  isConnected: boolean;
  lastUpdated: Date | null;
  priceNotice?: string;
  showMarketStatus?: boolean;
  actions?: React.ReactNode;
}

export function Topbar({ title, subtitle, isConnected, lastUpdated, actions, priceNotice, showMarketStatus = true }: TopbarProps) {
  const { theme, toggle } = useTheme();
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const route = currentRoute(pathname);
  return <>
    <header className="app-topbar" aria-label="Page controls">
      <div className="topbar-title">
        <span className="topbar-heading">{title}</span>
        {subtitle && <span className="topbar-subtitle">{subtitle}</span>}
      </div>
      <div className="topbar-mobile">
        <select aria-label="Navigate to page" value={route?.href ?? ""} onChange={e => { if (e.target.value) router.push(e.target.value); }}>
          {!route && <option value="">Select page</option>}
          {NAV_GROUPS.map(g => <optgroup key={g.label} label={g.label}>{g.items.map(i => <option key={i.href} value={i.href}>{i.label}</option>)}</optgroup>)}
        </select>
        <button type="button" className="topbar-theme" onClick={toggle} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>{theme === "dark" ? "☀" : "☾"}</button>
      </div>
      {showMarketStatus && <div className="topbar-status" role="status">
        <span aria-hidden="true" className="topbar-dot" style={{ background: isConnected ? "var(--up)" : "var(--text-3)" }} />
        <span>{isConnected ? "Socket connected" : "Polling"}</span>
        {lastUpdated && <span className="topbar-quote">Quote {lastUpdated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
      </div>}
      {actions && <div className="topbar-actions">{actions}</div>}
    </header>
    {priceNotice && <div className="price-notice" role="status">{priceNotice}</div>}
  </>;
}
