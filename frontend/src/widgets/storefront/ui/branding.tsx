export function ShopLogo({ name, src }: { name: string; src?: string }) {
  return src ? <img src={src} alt="" /> : <span>{name.slice(0, 2).toUpperCase()}</span>;
}
