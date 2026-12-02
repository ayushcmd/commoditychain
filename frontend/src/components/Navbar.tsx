"use client";

import { Topbar } from "./Topbar";

interface NavbarProps {
  isConnected: boolean;
  lastUpdated: Date | null;
  priceNotice?: string;
  activePage?: string;
}

export function Navbar({ isConnected, lastUpdated, activePage, priceNotice }: NavbarProps) {
  return <Topbar title={activePage ?? "CommodityChain"} isConnected={isConnected} lastUpdated={lastUpdated} priceNotice={priceNotice} />;
}
