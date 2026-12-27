const paths = {
  menu: "M3 5h18M3 12h18M3 19h18",
  sidebar: "M4 3.5h16a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 19V5A1.5 1.5 0 0 1 4 3.5zM9 4v16",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  brush: "m9 13 3 3c3-2.2 8-8.6 9.4-12.4.4-1.1-.1-1.4-1.2-1C16.2 4.1 11.6 9.2 9 13Zm0 0c-5.8-.6-3 5.9-7 7.7 5.6 1.4 10.1-.4 10-4.7",
  shop: "M3 10l2-7h14l2 7M4 14v7h16v-7M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 10l1-7m5 7-1-7M9 21v-6h6v6",
  layers: "M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5",
  archive: "M3 3h18v5H3zM5 8v12h14V8m-10 4h6",
  dots: "M5 12h.2M12 12h.2M19 12h.2",
  zoom: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
  edit: "M15 5l4 4M3 21l5-1L21 7a2.8 2.8 0 0 0-4-4L4 16z",
  alert: "M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 10v4m0 3v.2",
  file: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8m-8 4h5",
  filter: "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  help: "M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2.3c-1.5 1-2 1.3-2 2.7m0 3v.1",
  bell: "M5 10a7 7 0 0 1 14 0v3l2 4H3l2-4zM10 20q2 3 4 0M12 2v1",
  gear: "M10 2h4l.7 2.6 2 .9 2.3-1.2 2 3.4-1.8 2 .2 2.3 2.3 1.3-1.4 4-2.7-.1-1.7 1.6-.4 2.5h-7l-.4-2.5-1.7-1.6-2.7.1-1.4-4L4.6 12l.2-2.3-1.8-2 2-3.4 2.3 1.2 2-.9zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  down: "m6 9 6 6 6-6",
  external: "M13 4h7v7m0-7L10 14M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42",
  moon: "M21 13A9 9 0 1 1 11 3a7.5 7.5 0 0 0 10 10Z",
  left: "M20 12H4m7-7-7 7 7 7",
  right: "M4 12h16m-7-7 7 7-7 7",
  heart: "M20.5 5.8a5.4 5.4 0 0 0-7.7 0l-.8.8-.8-.8a5.45 5.45 0 0 0-7.7 7.7L12 21l8.5-7.5a5.45 5.45 0 0 0 0-7.7Z",
  bag: "M4 7.5h16l1 13H3l1-13Zm4 1V6a4 4 0 0 1 8 0v2.5",
  truck: "M3 17H2V5h12v12H8m6-9h4l4 5v4h-1m-7 0h2M8 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm13 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
  expand: "M5 19 19 5M6 5h13v13",
  plus: "M4 12h16M12 4v16",

  design: "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 9h18M10 9v12",
  products: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5",
  logout: "M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5",
  arrow: "M5 19 19 5M6 5h13v13",
  check: "m4 12 5 5L20 6",
  upload: "M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  phone: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 19h2",
  reset: "M3 4v6h6M3 10a9 9 0 1 1 2 8",
  copy: "M9 9h12v12H9zM15 5V3H3v12h2",

  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  close: "M5 5l14 14M5 19 19 5",
  settings: "M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  category: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
};
export function Icon({ name, filled = false, size = 21 }: { name: keyof typeof paths; filled?: boolean; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor"
    strokeWidth={name === "dots" ? 3.4 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}
