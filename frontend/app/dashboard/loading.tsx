import { HarzhaLogo } from "@/shared/ui/harzha-logo";

export default function Loading() {
  return <main className="route-state">
    <HarzhaLogo />
    <p role="status"><span className="spinner" aria-hidden="true" />Открываем кабинет…</p>
  </main>;
}
