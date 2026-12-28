import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@/shared/ui/icon";
import styles from "./design-section.module.css";

type Props = {
  title: string;
  id: string;
  icon: ComponentProps<typeof Icon>["name"];
  summary: ReactNode;
  issue?: boolean;
  children: ReactNode;
};

export function DesignSection({ title, id, icon, summary, issue, children }: Props) {
  return <details className={styles.section} data-issue={issue} onToggle={event => {
    const panel = event.currentTarget;
    if (!panel.open || !panel.getClientRects().length) return;
    const rect = panel.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - 130) panel.scrollIntoView({ block: "start", behavior: "instant" });
  }}>
    <summary className={styles.toggle} aria-labelledby={id} aria-describedby={id + "-value"}>
      <Icon name={icon} size={20} />
      <span className={styles.labels}>
        <strong id={id}>{title}</strong>
        <span id={id + "-value"}>{summary}</span>
      </span>
      <Icon name="down" size={18} />
    </summary>
    <div className={styles.body}>{children}</div>
  </details>;
}
