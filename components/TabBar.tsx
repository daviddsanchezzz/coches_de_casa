"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { put } from "@/lib/cache";
import { usePathname } from "next/navigation";

const P = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const ICONS: Record<string, React.ReactNode> = {
  home: <><path d="M4 11l8-7 8 7" /><path d="M6 10v9h12v-9" /><path d="M10 19v-5h4v5" /></>,
  fuel: <><path d="M5 20V5a2 2 0 012-2h6a2 2 0 012 2v15" /><path d="M4 20h12" /><path d="M8 7h4" /><path d="M15 9h2a2 2 0 012 2v5a1.500 1.500 0 003 0V9l-3-3" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16" /><path d="M9 3v4" /><path d="M15 3v4" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.400 15a1.700 1.700 0 00.3 1.800l.1.1a2 2 0 11-2.800 2.800l-.1-.1a1.700 1.700 0 00-1.800-.3 1.700 1.700 0 00-1 1.500V21a2 2 0 11-4 0v-.1a1.700 1.700 0 00-1.100-1.500 1.700 1.700 0 00-1.800.3l-.1.1a2 2 0 11-2.800-2.800l.1-.1a1.700 1.700 0 00.3-1.800 1.700 1.700 0 00-1.500-1H3a2 2 0 110-4h.1a1.700 1.700 0 001.500-1.100 1.700 1.700 0 00-.3-1.800l-.1-.1a2 2 0 112.800-2.800l.1.1a1.700 1.700 0 001.800.3H9a1.700 1.700 0 001-1.500V3a2 2 0 114 0v.1a1.700 1.700 0 001 1.500 1.700 1.700 0 001.800-.3l.1-.1a2 2 0 112.800 2.800l-.1.1a1.700 1.700 0 00-.3 1.800V9a1.700 1.700 0 001.500 1H21a2 2 0 110 4h-.1a1.700 1.700 0 00-1.500 1z" /></>,
};

const TABS = [
  { href: "/", label: "Aparcamiento", icon: "home", match: (p: string) => p === "/" },
  { href: "/repostajes", label: "Gasolina", icon: "fuel", match: (p: string) => p.startsWith("/repostaj") || p.startsWith("/repostar") },
  { href: "/gastos", label: "Gastos", icon: "calendar", match: (p: string) => p.startsWith("/gastos") },
  { href: "/admin", label: "Ajustes", icon: "gear", match: (p: string) => p.startsWith("/admin"), admin: true },
];

export default function TabBar() {
  const path = usePathname() ?? "/";
  const [admin, setAdmin] = useState(false);

  // Recuerda si eres administrador para que "Ajustes" no parpadee entre pantallas
  useLayoutEffect(() => {
    try {
      if (localStorage.getItem("cc_admin") === "1") setAdmin(true);
    } catch {}
  }, []);

  useEffect(() => {
    let off = false;
    fetch("/api/state", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (off || !j?.me) return;
        put("state", j);
        setAdmin(!!j.me.is_admin);
        try {
          localStorage.setItem("cc_admin", j.me.is_admin ? "1" : "0");
        } catch {}
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [path]);

  // La pantalla de la pegatina NFC va a pantalla completa
  if (path.startsWith("/aparcar")) return null;

  return (
    <nav className="tabbar" aria-label="Navegación">
      {TABS.filter((t) => !t.admin || admin).map((t) => {
        const on = t.match(path);
        return (
          <Link key={t.href} href={t.href} className={`tab ${on ? "on" : ""}`} aria-current={on ? "page" : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" {...P} aria-hidden="true">{ICONS[t.icon]}</svg>
            <span>{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
