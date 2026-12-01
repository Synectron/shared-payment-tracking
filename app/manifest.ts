import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Settora",
    short_name: "Settora",
    description:
      "Shared cards, UPI, and paybacks that need approval. Built by OpusKiln.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f4f0e6",
    theme_color: "#1f5c4d",
    lang: "en",
    categories: ["finance", "productivity"],
    // Flip prefer_related_applications to true after the Play listing is live.
    prefer_related_applications: false,
    related_applications: [
      {
        platform: "play",
        id: "com.opuskiln.settora",
        url: "https://play.google.com/store/apps/details?id=com.opuskiln.settora",
      },
    ],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
