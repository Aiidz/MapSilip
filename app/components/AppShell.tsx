"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { isNavigationItemActive } from "../lib/navigation.mjs";
import { PwaManager } from "./PwaManager";
import { SidebarProfileCard } from "./SidebarProfileCard";
import { Icon, type IconName } from "./Icon";
import { ThemeToggle } from "./ThemeToggle";
import { ManagementBuildingMapProvider } from "./ManagementBuildingMap";
import { ManagementToolbar } from "./ManagementToolbar";
import { ToolbarPopovers } from "./ToolbarPopovers";

type Area = "tenant" | "management" | "caretaker";
type NavItem = { label: string; href: string; icon: IconName; exact?: boolean; mobileLabel?: string };

const navigation: Record<Area, NavItem[]> = {
  tenant: [
    { label: "Home", href: "/tenant", icon: "home", exact: true },
    { label: "My Details", href: "/tenant/details", icon: "users" },
    { label: "Payments", href: "/tenant/payments", icon: "wallet" },
    { label: "Maintenance", href: "/tenant/maintenance", icon: "wrench" },
    { label: "Concerns & Suggestions", href: "/tenant/concerns", icon: "sparkles", mobileLabel: "Concerns" },
    { label: "Notifications", href: "/tenant/notifications", icon: "bell" },
    { label: "Visitors", href: "/tenant/visitors", icon: "calendar" },
    { label: "Rules & Regulations", href: "/tenant/rules", icon: "shield" },
    { label: "More", href: "/tenant/more", icon: "more" },
  ],
  management: [
    { label: "Dashboard", mobileLabel: "Overview", href: "/management", icon: "dashboard", exact: true },
    { label: "Room Management", mobileLabel: "Rooms", href: "/management/rooms", icon: "map" },
    { label: "Maintenance Map", href: "/management/maintenance", icon: "thermometer" },
    { label: "Visitors", href: "/management/visitors", icon: "calendar" },
    { label: "Payment Record", mobileLabel: "Payments", href: "/management/payments", icon: "receipt" },
    { label: "Concerns & Suggestions", mobileLabel: "Concerns", href: "/management/concerns", icon: "sparkles" },
    { label: "Notifications", href: "/management/notifications", icon: "bell" },
    { label: "More", href: "/management/more", icon: "more" },
  ],
  caretaker: [
    { label: "Dashboard", href: "/caretaker", icon: "dashboard", exact: true },
    { label: "Maintenance", href: "/caretaker/maintenance", icon: "wrench" },
    { label: "Notifications", href: "/caretaker/notifications", icon: "bell" },
    { label: "Profile", href: "/caretaker/profile", icon: "users" },
  ],
};

const managementMobileNavigation = [
  "/management",
  "/management/rooms",
  "/management/maintenance",
  "/management/visitors",
  "/management/payments",
  "/management/more",
];

function Brand({ area, desktop = false }: { area: Area; desktop?: boolean }) {
  return (
    <Link
      className="brand"
      href={area === "tenant" ? "/tenant" : area === "caretaker" ? "/caretaker" : "/management"}
      aria-label="MapSilip home"
    >
      <Image
        className="brand__logo brand__logo--light"
        src="/mapsilip-logo-combi.svg"
        alt=""
        width="1073"
        height="419"
        unoptimized
      />
      <Image
        className="brand__logo brand__logo--dark"
        src="/mapsilip-logo-real.svg"
        alt=""
        width="1073"
        height="419"
        unoptimized
      />
      <Image
        className="brand__mark"
        src="/mapsilip-logo-mark.svg"
        alt=""
        width="491"
        height="419"
        unoptimized
      />
      {!desktop && <span className="brand__text">
        <strong>MapSilip</strong>
        <small>Dormitory living, made simpler</small>
      </span>}
    </Link>
  );
}

function TenantToolbar({ authEnabled }: { authEnabled: boolean }) {
  return <div className="tenant-toolbar" aria-label="Tenant tools">
    <ThemeToggle />
    <ToolbarPopovers area="tenant" tenantAuthEnabled={authEnabled} />
  </div>;
}

const mapPages = new Set(['/management/rooms', '/management/maintenance', '/management/visitors']);

function switchesMapPage(from: string, to: string) {
  return from !== to && mapPages.has(from) && mapPages.has(to);
}

function portalScrollContainer(content: HTMLElement) {
  const main = content.closest('main');
  return main && /^(auto|scroll)$/.test(getComputedStyle(main).overflowY)
    ? main
    : document.scrollingElement;
}

function NavLinks({ area, mobile = false, collapsed = false }: { area: Area; mobile?: boolean; collapsed?: boolean }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const highlightRef = useRef<HTMLSpanElement>(null);
  const lastPosition = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    const highlight = highlightRef.current;
    if (!nav || !highlight) return;
    let animation: Animation | undefined;
    function place(animate: boolean) {
      const active = nav!.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) { highlight!.style.opacity = '0'; lastPosition.current = null; return; }
      const next = { x: active.offsetLeft, y: active.offsetTop, width: active.offsetWidth, height: active.offsetHeight };
      const previous = lastPosition.current;
      animation?.cancel();
      Object.assign(highlight!.style, { left: `${next.x}px`, top: `${next.y}px`, width: `${next.width}px`, height: `${next.height}px`, opacity: '1', backgroundColor: getComputedStyle(active).backgroundColor, borderRadius: getComputedStyle(active).borderRadius });
      if (animate && previous && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        animation = highlight!.animate([
          { transform: `translate(${previous.x-next.x}px, ${previous.y-next.y}px) scale(${previous.width/next.width}, ${previous.height/next.height})` },
          { transform: 'none' },
        ], { duration: 380, easing: 'cubic-bezier(.16, 1, .3, 1)' });
      }
      lastPosition.current = next;
    }
    place(true);
    const observer = new ResizeObserver(() => place(false));
    observer.observe(nav);
    return () => { observer.disconnect(); animation?.cancel(); };
  }, [pathname, collapsed, mobile]);
  const items = mobile && area === "caretaker"
    ? navigation.caretaker
    : mobile && area === "tenant"
    ? ["/tenant", "/tenant/payments", "/tenant/maintenance", "/tenant/concerns", "/tenant/more"].flatMap((href) =>
      navigation.tenant.filter((item) => item.href === href)
    )
    : mobile && area === "management"
    ? managementMobileNavigation.flatMap((href) =>
      navigation.management.filter((item) => item.href === href)
    )
    : navigation[area].filter((item) => item.label !== "More");
  return (
    <nav
      ref={navRef}
      className={mobile ? "mobile-nav" : "side-nav"}
      id={mobile ? undefined : "desktop-primary-navigation"}
      aria-label={mobile
        ? "Primary navigation"
        : `${area === "tenant" ? "Tenant" : area === "caretaker" ? "Caretaker" : "Management"} navigation`}
    >
      <span ref={highlightRef} className="nav-active-highlight" aria-hidden="true" />
      {items.map((item) => {
        const active = isNavigationItemActive(pathname, item.href, item.exact);
        const mapSwitch = switchesMapPage(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={mapSwitch ? true : undefined}
            scroll={mapSwitch ? false : undefined}
            onNavigate={() => {
              if (!mapSwitch) return;
              const content = document.querySelector<HTMLElement>('.portal-page-content');
              const scroller = content && portalScrollContainer(content);
              if (content && scroller) {
                // Reserve the visible scroll range while the destination streams in.
                content.dataset.mapScrollTo = item.href;
                content.dataset.mapScrollTop = String(scroller.scrollTop);
                content.style.minHeight = Math.min(content.offsetHeight, scroller.scrollTop + scroller.clientHeight) + 'px';
              }
            }}
            className={`nav-link${active ? " nav-link--active" : ""}`}
            aria-current={active ? "page" : undefined}
            title={collapsed ? item.label : undefined}
          >
            <Icon name={item.icon} />
            <span>{mobile ? item.mobileLabel ?? item.label : item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function DesktopSidebar({ area }: { area: Area }) {
  const [collapsed, setCollapsed] = useState(false);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const lastDragTime = useRef<number | null>(null);
  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest('a,button,input,textarea,select,[role="button"]'))) return;
    dragStart.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const start = dragStart.current;
    dragStart.current = null;
    if (!start) return;
    const deltaX = event.clientX - start.x;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) <= Math.abs(event.clientY - start.y)) return;
    if ((deltaX < 0 && !collapsed) || (deltaX > 0 && collapsed)) {
      lastDragTime.current = event.timeStamp;
      setCollapsed(deltaX < 0);
    }
  };
  const handleBackgroundClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (lastDragTime.current !== null && event.timeStamp - lastDragTime.current < 80) {
      lastDragTime.current = null;
      return;
    }
    lastDragTime.current = null;
    const target = event.target;
    if (target instanceof Element && target.closest('a,button,input,textarea,select,[role="button"]')) return;
    if (target === event.currentTarget || (target instanceof Element && target.closest('.side-nav,.sidebar-caption,.sidebar-brand-row'))) {
      setCollapsed(value => !value);
    }
  };
  return (
    <aside
      className="desktop-sidebar"
      data-sidebar-collapsed={collapsed}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => { dragStart.current = null; }}
      onClick={handleBackgroundClick}
    >
      <div className="sidebar-brand-row">
        <Brand area={area} desktop />
      </div>
      <div className="sidebar-caption">MENU</div>
      <NavLinks area={area} collapsed={collapsed} />
      <SidebarProfileCard area={area} />
    </aside>
  );
}

function PortalPageContent({ pathname, children }: { pathname: string; children: ReactNode }) {
  const previousPath = useRef(pathname);
  const element = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (previousPath.current === pathname) return;
    const mapSwitch = switchesMapPage(previousPath.current, pathname);
    previousPath.current = pathname;
    const content = element.current;
    const capturedTop = content?.dataset.mapScrollTo === pathname ? Number(content.dataset.mapScrollTop) : undefined;
    if (content) {
      delete content.dataset.mapScrollTo;
      delete content.dataset.mapScrollTop;
    }
    if (!mapSwitch && content) {
      content.style.minHeight = '';
      // The portal scrolls inside a persistent main element across route changes.
      portalScrollContainer(content)?.scrollTo({ top: 0, behavior: 'instant' });
    }
    if (mapSwitch && content) {
      let pendingTop = capturedTop;
      const release = () => {
        const scroller = portalScrollContainer(content);
        if (!scroller) return;
        const height = content.style.minHeight;
        if (!height && pendingTop === undefined) return;
        const top = pendingTop ?? scroller.scrollTop;
        content.style.minHeight = '';
        const fits = scroller.scrollHeight - scroller.clientHeight >= top;
        if (!fits && height) {
          content.style.minHeight = height;
        }
        if (scroller.scrollTop !== top) scroller.scrollTo({ top, behavior: 'instant' });
        if (fits) pendingTop = undefined;
      };
      release();
      const observer = new MutationObserver(release);
      observer.observe(content, { childList: true, subtree: true });
      const scroller = portalScrollContainer(content);
      const scrollEvents = scroller === document.scrollingElement ? window : scroller;
      const cancelRestore = () => {
        pendingTop = undefined;
        content.style.minHeight = '';
        observer.disconnect();
      };
      scroller?.addEventListener('wheel', cancelRestore, { passive: true });
      scroller?.addEventListener('touchstart', cancelRestore, { passive: true });
      scroller?.addEventListener('pointerdown', cancelRestore, { passive: true });
      scrollEvents?.addEventListener('scroll', release, { passive: true });
      const animation = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? undefined :
        content.animate?.([{ opacity: .78 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
      return () => {
        observer.disconnect();
        scroller?.removeEventListener('wheel', cancelRestore);
        scroller?.removeEventListener('touchstart', cancelRestore);
        scroller?.removeEventListener('pointerdown', cancelRestore);
        scrollEvents?.removeEventListener('scroll', release);
        animation?.cancel();
      };
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Keep the page mounted and fixed sheets anchored to the viewport.
    const node = element.current;
    if (!node) return;
    const motion = typeof getComputedStyle === 'function' ? getComputedStyle(node) : null;
    const animation = node.animate?.([{ opacity: 0 }, { opacity: 1 }], {
      duration: Number.parseFloat(motion?.getPropertyValue('--motion-overlay') || '440') || 440,
      easing: motion?.getPropertyValue('--motion-ease').trim() || 'cubic-bezier(.22, .61, .36, 1)',
    });
    return () => animation?.cancel();
  }, [pathname]);

  return (
    <div ref={element} className="portal-page-content">
      {children}
    </div>
  );
}

export function AppShell(
  { area, children, staffAuthEnabled = false, tenantAuthEnabled = false, authenticatedUserId, pushEnabled = false }: { authenticatedUserId?: string; pushEnabled?: boolean; area: Area; children: ReactNode; staffAuthEnabled?: boolean; tenantAuthEnabled?: boolean },
) {
  const isTenant = area === "tenant";
  const pathname = usePathname();
  const mainRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const headerScope = mapPages.has(pathname) ? 'management-maps' : pathname;

  useEffect(() => {
    const main = mainRef.current;
    const header = headerRef.current;
    if (!main || !header) return;
    const mobile = window.matchMedia('(max-width: 999px)');
    let previousTop = main.scrollTop;
    let offset = 0;
    const reveal = () => {
      offset = 0;
      header.style.transform = 'translateY(0)';
    };
    reveal();
    const onScroll = () => {
      // Clamp elastic overscroll so bouncing at the bottom cannot reveal the header.
      const top = Math.max(0, Math.min(main.scrollTop, main.scrollHeight - main.clientHeight));
      const delta = top - previousTop;
      previousTop = top;
      if (!mobile.matches || header.contains(document.activeElement)) return reveal();
      offset = top <= 0 ? 0 : Math.max(0, Math.min(header.offsetHeight, offset + delta));
      header.style.transform = `translateY(${-offset}px)`;
    };
    main.addEventListener('scroll', onScroll, { passive: true });
    header.addEventListener('focusin', reveal);
    mobile.addEventListener('change', reveal);
    return () => {
      main.removeEventListener('scroll', onScroll);
      header.removeEventListener('focusin', reveal);
      mobile.removeEventListener('change', reveal);
    };
  }, [headerScope]);

  return (
    <div className={`app-shell app-shell--${area}`}>
      <a className="skip-link" href="#main-content">Skip to content</a>

      <DesktopSidebar area={area} />

      <main ref={mainRef} className="main-content" id="main-content" tabIndex={-1}>
        <header ref={headerRef} className="mobile-topbar">
          <Brand area={area} />
          <div className="mobile-topbar__actions"><ThemeToggle />
            <ToolbarPopovers area={area} compact staffAuthEnabled={staffAuthEnabled} tenantAuthEnabled={tenantAuthEnabled} />
          </div>
        </header>
        {isTenant && <TenantToolbar authEnabled={tenantAuthEnabled} />}
        <div className="content-wrap">
          {!isTenant && <ManagementToolbar area={area} staffAuthEnabled={staffAuthEnabled} />}
          <PortalPageContent pathname={pathname}>
            {area === "management" ? <ManagementBuildingMapProvider active={mapPages.has(pathname)}>{children}</ManagementBuildingMapProvider> : children}
          </PortalPageContent>
          <footer className="page-footer">
            <span>MapSilip</span>
          </footer>
        </div>
      </main>

      <NavLinks area={area} mobile />
      {authenticatedUserId && <PwaManager tenant={isTenant} key={authenticatedUserId} userId={authenticatedUserId} pushEnabled={pushEnabled} />}
    </div>
  );
}
