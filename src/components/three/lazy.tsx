"use client";

// Three.js canvases only render on the client.
import dynamic from "next/dynamic";

export const WaveField = dynamic(() => import("./wave-field"), {
  ssr: false,
  loading: () => <div className="size-full" />,
});

export const CityBoard = dynamic(() => import("./city-board"), {
  ssr: false,
  loading: () => <div className="size-full" />,
});
