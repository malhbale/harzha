const paths = {
  hanger: "M9.5 6a2.5 2.5 0 1 1 3.8 2.15c-.8.46-1.3.85-1.3 1.85v1l9.1 5.7A1.25 1.25 0 0 1 20.45 19H3.55a1.25 1.25 0 0 1-.65-2.3L12 11",
  zoom: "M3 9V4h5M16 4h5v5M3 15v5h5m8 0h5v-5M9 12h6m-3-3v6",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42",
  moon: "M21 13A9 9 0 1 1 11 3a7.5 7.5 0 0 0 10 10Z",
  left: "M20 12H4m7-7-7 7 7 7",
  right: "M4 12h16m-7-7 7 7-7 7",
  heart: "M20.5 5.8a5.4 5.4 0 0 0-7.7 0l-.8.8-.8-.8a5.45 5.45 0 0 0-7.7 7.7L12 21l8.5-7.5a5.45 5.45 0 0 0 0-7.7Z",
  bag: "M4 7.5h16l1 13H3l1-13Zm4 1V6a4 4 0 0 1 8 0v2.5",
  truck: "M3 17H2V5h12v12H8m6-9h4l4 5v4h-1m-7 0h2M8 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm13 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
  expand: "M5 19 19 5M6 5h13v13",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5.5 5 5",
  close: "m6 6 12 12M6 18 18 6",
  plus: "M4 12h16M12 4v16",
};

export function ShopIcon({ name, filled = false }: { name: keyof typeof paths; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
