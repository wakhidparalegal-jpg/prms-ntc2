import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PRMS Welding Plant 2",
    short_name: "PRMS WLD2",
    description:
      "Production Report Monitoring System for Welding Plant 2 Group Leaders & Management",
    start_url: "/",
    display: "standalone",
    background_color: "#070b14",
    theme_color: "#0d1322",
    icons: [
      {
        src: "/icons/prms-icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/prms-icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
