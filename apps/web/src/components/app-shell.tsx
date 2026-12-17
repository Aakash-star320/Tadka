"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "../lib/cognito";
import { Botanical, Icon } from "./icon";

export function AppShell({
  children,
  active,
}: {
  children: ReactNode;
  active?: string;
}) {
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState(false);
  const router = useRouter();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href="/home">
          <svg className="brand-mark" viewBox="0 0 60 60" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="3">
              {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                <ellipse
                  key={a}
                  cx="30"
                  cy="16"
                  rx="4"
                  ry="11"
                  transform={`rotate(${a} 30 30)`}
                />
              ))}
              <circle cx="30" cy="30" r="4" />
            </g>
          </svg>
          <span>Tadka</span>
        </Link>
        <nav aria-label="Main navigation">
          {[
            ["/home", "Home", "home"],
            ["/cookbook", "My Cookbook", "book"],
            ["/search", "Search", "search"],
          ].map(([href, label, icon]) => (
            <Link
              key={href}
              href={href}
              className={`nav-link ${active === label ? "active" : ""}`}
            >
              <Icon name={icon} />
              <span>{label}</span>
            </Link>
          ))}
          <button className="nav-link" onClick={() => setNotice(true)}>
            <Icon name="sparkles" />
            <span>Cooking Assistant</span>
          </button>
          <div className="nav-divider" />
          <Link
            href="/family"
            className={`nav-link ${active === "Family" ? "active" : ""}`}
          >
            <Icon name="users" />
            <span>Family</span>
          </Link>
          <button className="nav-link" onClick={() => setMenu(!menu)}>
            <Icon name="settings" />
            <span>Settings</span>
          </button>
        </nav>
        <Botanical className="sidebar-botanical" />
      </aside>
      <main className="app-content">
        <header className="topbar">
          <Link href="/search" className="global-search">
            <Icon name="search" />
            <span>Search recipes, ingredients, or family members...</span>
          </Link>
          <div className="topbar-actions">
            <button
              className="icon-button notification-button"
              aria-label="Notifications"
              onClick={() => setNotice(!notice)}
            >
              <Icon name="bell" size={29} />
            </button>
            <button
              className="profile-button"
              aria-label="Profile and sign out"
              onClick={() => setMenu(!menu)}
            >
              <img src="/images/demo/mummy.png" alt="Demo profile" />
            </button>
          </div>
        </header>
        {notice && (
          <div className="shell-popover">
            <strong>Your family kitchen</strong>
            <p>
              The cooking assistant is coming later. Your recipes always stay
              private.
            </p>
            <button onClick={() => setNotice(false)}>Close</button>
          </div>
        )}
        {menu && (
          <div className="shell-popover">
            <strong>Account</strong>
            <p>You are viewing a sample cookbook.</p>
            <button
              onClick={async () => {
                await signOut();
                router.replace("/sign-in");
              }}
            >
              Sign out
            </button>
          </div>
        )}
        {children}
        <footer className="prototype-footer">
          Sample cookbook · Generated imagery and illustrative recipe content
        </footer>
      </main>
    </div>
  );
}
