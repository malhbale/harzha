"use client";

import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { HarzhaLogo } from "@/shared/ui/harzha-logo";
import { Icon } from "@/shared/ui/icon";
import { ShopLogo } from "@/widgets/storefront";
import type { Section } from "./dashboard";
import type { Panel } from "./dashboard-dialog";
import styles from "./seller-navigation.module.css";

type NavigationProps = {
  section: Section;
  unsaved: Record<Section, boolean>;
  busy: boolean;
  editing: boolean;
  count: number;
  alerts: number;
  owner: string;
  logo?: string;
  collapsed: boolean;
  toggle: () => void;
  show: (next: Section) => void;
  open: (panel: Panel) => void;
};

type IconName = ComponentProps<typeof Icon>["name"];

const sections = {
  overview: { label: "Обзор", icon: "home" },
  inventory: { label: "Товары", icon: "products" },
  categories: { label: "Категории", icon: "category" },
  design: { label: "Оформление", icon: "brush" },
  settings: { label: "Настройки", icon: "gear" },
} as const satisfies Record<Section, { label: string; icon: IconName }>;

const catalogSections = ["inventory", "categories"] as const;
const storefrontSections = ["design"] as const;

function Item({ target, label, name, designLabel, icon, avatar, badge, owner, current = false, dirty = false, disabled, dialog = false, onClick }: {
  target: Section | Panel;
  label: string;
  name?: string;
  designLabel?: "short" | "long";
  icon?: IconName;
  avatar?: ReactNode;
  badge?: number;
  owner?: string;
  current?: boolean;
  dirty?: boolean;
  disabled: boolean;
  dialog?: boolean;
  onClick: () => void;
}) {
  const descriptionId = useId();
  const description = [dirty && "Есть несохранённые изменения", badge !== undefined && (
    target === "inventory" ? `Всего товаров: ${badge}` : `Количество уведомлений: ${badge}`
  )].filter(Boolean).join(". ");
  return <button type="button" className={styles.item} data-nav-target={target} data-design-label={designLabel}
    aria-label={owner ? `Профиль магазина @${owner}` : name ?? label}
    aria-current={current ? "page" : undefined} aria-haspopup={dialog ? "dialog" : undefined}
    aria-describedby={description ? descriptionId : undefined}
    title={owner ? `Профиль магазина @${owner}` : name ?? label}
    data-dirty={dirty || undefined} data-alert={(target === "alerts" && badge !== undefined) || undefined}
    disabled={disabled} onClick={onClick}>
    <span className={styles.glyph} aria-hidden="true">{icon && <Icon name={icon} size={21} />}{avatar}</span>
    <span className={styles.itemText}>
      <span>{label}</span>
      {owner && <span className={styles.owner}>@{owner}</span>}
    </span>
    {badge !== undefined && <span className={styles.badge} aria-hidden="true">{badge}</span>}
    {owner && <span className={styles.profileMore}><Icon name="dots" size={19} /></span>}
    {description && <span className="sr-only" id={descriptionId}>{description}</span>}
  </button>;
}

function Group({ title, section, members, unsaved, children }: {
  title: string;
  section: Section;
  members: readonly Section[];
  unsaved: Record<Section, boolean>;
  children: ReactNode;
}) {
  const id = useId();
  const current = members.includes(section);
  const dirty = members.some(member => unsaved[member]);
  const [disclosure, setDisclosure] = useState({ section, expanded: true });
  if (disclosure.section !== section) setDisclosure({ section, expanded: current || disclosure.expanded });
  const { expanded } = disclosure;

  return <div className={styles.group} data-expanded={expanded}>
    <button className={styles.groupToggle} type="button" data-nav-target={`${members[0]}-group`}
      aria-expanded={expanded} aria-controls={id}
      data-current={(!expanded && current) || undefined} data-dirty={(!expanded && dirty) || undefined}
      aria-describedby={!expanded && (current || dirty) ? `${id}-description` : undefined}
      onClick={() => setDisclosure({ section, expanded: !expanded })}>
      {title}
      <Icon name="down" size={17} />
    </button>
    {!expanded && (current || dirty) && <span id={`${id}-description`} className="sr-only">
      {current && `Активный раздел: ${sections[section].label}.`}{dirty && " Есть несохранённые изменения."}
    </span>}
    <div id={id} className={styles.groupItems}>{children}</div>
  </div>;
}

function NavigationItems({ section, unsaved, busy, editing, count, alerts, owner, logo, show, open, rail }:
  Omit<NavigationProps, "collapsed" | "toggle"> & { rail?: boolean }) {
  function sectionItem(target: Section, designLabel?: "short" | "long") {
    const label = designLabel === "short" ? "Дизайн" : sections[target].label;
    return <Item target={target} label={label} icon={sections[target].icon} designLabel={designLabel}
      name={designLabel ? `${label} — Конструктор витрины` : undefined} current={target === section} dirty={unsaved[target]}
      badge={target === "inventory" ? count : undefined} disabled={busy || (editing && target === "overview")}
      onClick={() => show(target)} />;
  }

  return <>
    {sectionItem("overview")}
    <Item target="alerts" label="Уведомления" icon="bell" badge={alerts || undefined} disabled={busy} dialog
      onClick={() => open("alerts")} />
    <Group title="Каталог" section={section} members={catalogSections} unsaved={unsaved}>
      {sectionItem("inventory")}
      {sectionItem("categories")}
    </Group>
    <Group title="Витрина" section={section} members={storefrontSections} unsaved={unsaved}>
      {sectionItem("design", "long")}
      {rail && sectionItem("design", "short")}
      <Item target="publish" label="Видимость" icon="eye" disabled={busy} dialog onClick={() => open("publish")} />
    </Group>
    <div className={styles.footer}>
      {sectionItem("settings")}
      <Item target="help" label="Помощь" icon="help" disabled={busy} dialog onClick={() => open("help")} />
      <div className={styles.profile}>
        <Item target="profile" label="Профиль" avatar={<span className={styles.avatar}><ShopLogo name={owner} src={logo} /></span>}
          owner={owner} disabled={busy} dialog onClick={() => open("profile")} />
      </div>
    </div>
  </>;
}

function selectedItem(rail: HTMLElement) {
  return Array.from(rail.querySelectorAll<HTMLButtonElement>('[aria-current="page"]')).find(item => item.getClientRects().length) ?? null;
}

const headerTargets = "[data-seller-header] button[data-nav-target]";
const navigationTargets = `${headerTargets}, [data-seller-navigation] > nav button[data-nav-target]`;

function isVisible(button: HTMLButtonElement) {
  return button.getClientRects().length > 0 && getComputedStyle(button).visibility === "visible";
}

function isAvailable(button: HTMLButtonElement) {
  return !button.matches(':disabled, [aria-disabled="true"]') && !button.closest("[inert]") && isVisible(button);
}

export function visibleNavigationTarget(trigger: Element | null): HTMLButtonElement | undefined {
  const target = trigger?.getAttribute("data-nav-target");
  if (!trigger || !target) return;
  if (trigger instanceof HTMLButtonElement && trigger.matches(navigationTargets) && isAvailable(trigger)) return trigger;

  return Array.from(trigger.ownerDocument.querySelectorAll<HTMLButtonElement>(navigationTargets))
    .find(button => button.dataset.navTarget === target && isAvailable(button));
}

function revealItem(rail: HTMLElement, item: Element | null) {
  if (!item || rail.scrollWidth <= rail.clientWidth) return;
  const left = rail.getBoundingClientRect().left + rail.clientLeft;
  const right = left + rail.clientWidth;
  const button = item.getBoundingClientRect();
  if (button.left < left) rail.scrollLeft += Math.floor(button.left - left);
  else if (button.right > right) rail.scrollLeft += Math.ceil(button.right - right);
}

export function SellerNavigation(props: NavigationProps) {
  const { section, busy, editing, collapsed, toggle, show, open } = props;
  const rootRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerId = useId();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useLayoutEffect(() => {
    const root = rootRef.current!;
    const rail = railRef.current!;
    const menu = menuRef.current!;
    const drawer = drawerRef.current!;
    let lastFocused: HTMLButtonElement | null = null;
    let revealFrame = 0;

    function manages(button: HTMLButtonElement) {
      return root.contains(button) || button.matches(headerTargets);
    }

    function rememberFocus(event: FocusEvent) {
      const element = event.target;
      lastFocused = element instanceof HTMLButtonElement && manages(element) ? element : null;
      cancelAnimationFrame(revealFrame);
      if (lastFocused && rail.contains(lastFocused)) {
        const button = lastFocused;
        revealItem(rail, button);
        revealFrame = requestAnimationFrame(() => {
          if (document.activeElement === button) revealItem(rail, button);
        });
      }
    }

    function clearOutsideFocus(event: PointerEvent) {
      if (event.target instanceof Element && !root.contains(event.target) && !event.target.closest(headerTargets)) {
        lastFocused = null;
      }
    }

    const observer = new ResizeObserver(() => {
      const selected = selectedItem(rail);
      const active = document.activeElement === document.body ? lastFocused : document.activeElement;
      if (drawer.open && !menu.getClientRects().length) {
        drawer.close();
        setDrawerOpen(false);
      }

      if (active instanceof HTMLButtonElement && manages(active) && !isVisible(active)) {
        const target = active.dataset.navTarget;
        const related = target ? rail.querySelector<HTMLButtonElement>(`[data-nav-target="${CSS.escape(target)}"]`) : null;
        const group = related?.closest(`.${styles.group}`)?.querySelector<HTMLButtonElement>(`.${styles.groupToggle}`);
        const toggle = rail.querySelector<HTMLButtonElement>(`.${styles.railToggle}`);
        const next = visibleNavigationTarget(active) ?? [group, menu, selected, toggle].find(button => button && isAvailable(button));
        (next ?? rail).focus({ preventScroll: true });
      }
      const focused = document.activeElement;
      revealItem(rail, focused instanceof HTMLButtonElement && rail.contains(focused) ? focused : selected);
    });
    observer.observe(root);
    document.addEventListener("focusin", rememberFocus);
    document.addEventListener("pointerdown", clearOutsideFocus);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(revealFrame);
      document.removeEventListener("focusin", rememberFocus);
      document.removeEventListener("pointerdown", clearOutsideFocus);
    };
  }, []);

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (rail) revealItem(rail, selectedItem(rail));
  }, [section]);

  function openDrawer() {
    drawerRef.current?.showModal();
    closeRef.current?.focus({ preventScroll: true });
    setDrawerOpen(true);
  }

  function closeDrawer() {
    drawerRef.current?.close();
    setDrawerOpen(false);
  }

  return <div ref={rootRef} className={styles.navigation} data-seller-navigation>
    <nav ref={railRef} className={styles.rail} data-collapsed={collapsed} tabIndex={-1} aria-label="Разделы кабинета">
      <div className={styles.brandRow}>
        <button type="button" className={styles.brand} data-nav-target="overview" aria-label="Harzha, обзор" title="Harzha, обзор"
          disabled={busy || editing} onClick={() => show("overview")}><HarzhaLogo /></button>
        <button type="button" className={`icon-button ${styles.railToggle}`} aria-expanded={!collapsed}
          aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
          title={collapsed ? "Развернуть меню" : "Свернуть меню"} onClick={toggle}><Icon name="sidebar" /></button>
      </div>
      <button ref={menuRef} type="button" className={`${styles.item} ${styles.menu}`} aria-haspopup="dialog"
        aria-expanded={drawerOpen} aria-controls={drawerId} disabled={busy} onClick={openDrawer}>
        <span className={styles.glyph}><Icon name="menu" size={22} /></span><span className={styles.itemText}>Меню</span>
      </button>
      <NavigationItems {...props} rail />
    </nav>
    <dialog ref={drawerRef} id={drawerId} className={styles.drawer} aria-label="Меню кабинета"
      onCancel={event => { event.preventDefault(); closeDrawer(); }}
      onClick={event => { if (event.target === event.currentTarget) closeDrawer(); }}>
      <nav className={styles.drawerContent} aria-label="Разделы кабинета">
        <div className={styles.brandRow}>
          <HarzhaLogo />
          <button ref={closeRef} type="button" className="icon-button" aria-label="Закрыть меню" onClick={closeDrawer}>
            <Icon name="close" />
          </button>
        </div>
        <NavigationItems {...props} show={next => { closeDrawer(); show(next); }} open={panel => { closeDrawer(); open(panel); }} />
      </nav>
    </dialog>
  </div>;
}
