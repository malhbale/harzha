import { redirect } from "next/navigation";
import { currentShop } from "@/entities/seller";
import { PlatformHeader } from "@/shared/ui/platform-header";
import { SellerForm } from "./form";
import { messages, type Failure } from "./messages";
import styles from "./auth.module.css";

type AuthPageProps = { searchParams: Promise<{ error?: string | string[] }> };

async function SellerPage({ register = false, searchParams }: AuthPageProps & { register?: boolean }) {
  if (await currentShop()) redirect("/dashboard");
  const code = (await searchParams)?.error;
  const error = typeof code === "string" && Object.hasOwn(messages, code) ? messages[code as Failure] : "";
  return <main className="home-shell">
    <PlatformHeader />
    <section className={styles.card}>
      <SellerForm register={register} initialError={error} />
    </section>
  </main>;
}

export function RegisterPage(props: AuthPageProps) {
  return <SellerPage register searchParams={props.searchParams} />;
}

export function LoginPage(props: AuthPageProps) {
  return <SellerPage searchParams={props.searchParams} />;
}
