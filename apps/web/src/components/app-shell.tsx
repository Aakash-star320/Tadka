"use client";
import Link from "next/link";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "../lib/cognito";
import { clearRecipeCache } from "../lib/api";
import { endGuestMode } from "../lib/guest-mode";
import { Botanical, Icon } from "./icon";
import { TadkaMark } from "./tadka-mark";

type Panel = "notice" | "menu" | null;

type NavItem = {
  href: string;
  label: string;
  /** Shorter label used in the mobile bottom bar. */
  short?: string;
  icon: string;
};

const MAIN_NAV: NavItem[] = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/cookbook", label: "My Cookbook", short: "Cookbook", icon: "book" },
  { href: "/search", label: "Search", icon: "search" },
  {
    href: "/assistant",
    label: "Cooking Assistant",
    short: "Assistant",
    icon: "sparkles",
  },
];

const FAMILY_NAV: NavItem = {
  href: "/family",
  label: "Collection",
  icon: "folder",
};

function NavLabel({ label, short }: { label: string; short?: string }) {
  if (short && short !== label) {
    return (
      <span>
        <span className="label-full">{label}</span>
        <span className="label-short">{short}</span>
      </span>
    );
  }
  return <span>{label}</span>;
}

export function AppShell({
  children,
  active,
  guestMode = false,
}: {
  children: ReactNode;
  active?: string;
  guestMode?: boolean;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [searchText, setSearchText] = useState("");
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const popoverId = useId();

  const isAssistant = active === "Cooking Assistant";

  // `active` (a nav label) wins when a page passes it; otherwise use the URL.
  const isActive = (item: NavItem) =>
    active !== undefined
      ? active === item.label
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const toggle = (next: Exclude<Panel, null>) =>
    setPanel((current) => (current === next ? null : next));

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = searchText.trim();
    if (isAssistant) {
      const textarea = document.getElementById("assistant-question");
      if (textarea instanceof HTMLTextAreaElement) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        setter?.call(textarea, value);
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        textarea.focus();
      }
      return;
    }
    router.push(`/search${value ? `?q=${encodeURIComponent(value)}` : ""}`);
  }

  // Close popovers on Escape or when clicking anywhere outside them.
  useEffect(() => {
    if (!panel) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanel(null);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && !target.closest("[data-popover]")) {
        setPanel(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [panel]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(false);
    try {
      await signOut();
      clearRecipeCache();
      router.replace("/sign-in");
    } catch {
      setSignOutError(true);
      setSigningOut(false);
    }
  }

  const renderNavLink = (item: NavItem) => {
    const current = isActive(item);
    const assistant = item.href === "/assistant";
    return (
      <Link
        key={item.href}
        href={item.href}
        title={item.label}
        aria-current={current ? "page" : undefined}
        className={`nav-link${current ? " active" : ""}${assistant ? " nav-link-assistant" : ""}`}
      >
        <Icon name={item.icon} />
        <NavLabel label={item.label} short={item.short} />
      </Link>
    );
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link className="brand" href="/home">
          <TadkaMark className="brand-mark" />
          <span>Tadka</span>
        </Link>
        <nav aria-label="Main navigation">
          {MAIN_NAV.map(renderNavLink)}
          <div className="nav-divider" role="separator" />
          {renderNavLink(FAMILY_NAV)}
        </nav>
        <Botanical className="sidebar-botanical" />
      </aside>
      <main className="app-content" id="main-content">
        <header className={`topbar${isAssistant ? " assistant-topbar" : ""}`}>
          {isAssistant && (
            <div className="assistant-topbar-title">
              <strong>Cooking Assistant</strong>
              <span>Tadka AI · Your Kitchen Companion</span>
            </div>
          )}
          <form className="global-search" role="search" onSubmit={submitSearch}>
            <Icon name="search" />
            <input aria-label={isAssistant ? "Ask Tadka AI" : "Search recipes or ingredients"} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder={isAssistant ? "Ask Tadka AI anything about this recipe..." : "Search recipes or ingredients..."} />
            <button type="submit" aria-label={isAssistant ? "Use question" : "Search"}><Icon name="arrow" /></button>
          </form>
          <div className="topbar-actions">
            <button
              type="button"
              className="icon-button notification-button"
              aria-label="Notifications"
              data-popover
              aria-haspopup="dialog"
              aria-expanded={panel === "notice"}
              aria-controls={panel === "notice" ? popoverId : undefined}
              onClick={() => toggle("notice")}
            >
              <Icon name="bell" size={26} />
            </button>
            <button
              type="button"
              className="profile-button"
              aria-label={guestMode ? "Account and sign in" : "Account and sign out"}
              data-popover
              aria-haspopup="dialog"
              aria-expanded={panel === "menu"}
              aria-controls={panel === "menu" ? popoverId : undefined}
              onClick={() => toggle("menu")}
            >
              <img
                src="/images/person-placeholder.svg"
                alt=""
                width={64}
                height={64}
                decoding="async"
              />
            </button>
          </div>
        </header>

        {panel === "notice" && (
          <div
            id={popoverId}
            className="shell-popover"
            role="dialog"
            aria-label="Notifications"
            data-popover
          >
            <div className="popover-head">
              <Icon name="bell" size={22} />
              <strong>Notifications</strong>
            </div>
            <p>No notifications right now.</p>
            <button type="button" onClick={() => setPanel(null)}>
              Close
            </button>
          </div>
        )}

        {panel === "menu" && (
          <div
            id={popoverId}
            className="shell-popover"
            role="dialog"
            aria-label="Account"
            data-popover
          >
            <div className="popover-head">
              <img
                className="popover-avatar"
                src="/images/person-placeholder.svg"
                alt=""
                width={44}
                height={44}
                decoding="async"
              />
              <div>
                <strong>{guestMode ? "Sign in" : "Account"}</strong>
              </div>
            </div>
            {signOutError && (
              <p className="popover-error" role="alert">
                Couldn’t sign out. Check your connection and try again.
              </p>
            )}
            {guestMode ? <button type="button" className="popover-primary" onClick={() => { endGuestMode(); router.replace("/sign-in"); }}>Sign in</button> : <button
              type="button"
              className="popover-primary"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>}
          </div>
        )}

        {children}
      </main>
    </div>
  );
}
