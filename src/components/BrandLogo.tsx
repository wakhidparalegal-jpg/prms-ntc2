"use client";

import React, { useEffect, useRef, useState } from "react";

const DRIVE_FILE_ID = "1CqW0KoB0ohRTs6KZpkz6suc4y2l3igWr";

function processLogoCanvas(imgEl: HTMLImageElement): string | null {
  try {
    const w = imgEl.naturalWidth || 0;
    const h = imgEl.naturalHeight || 0;
    if (!w || !h) return null;

    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(imgEl, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    const rowLit: number[] = [];
    const rowMinX: number[] = [];
    const rowMaxX: number[] = [];
    let minY = h;
    let maxY = -1;

    for (let y = 0; y < h; y++) {
      let rCnt = 0;
      let rMin = w;
      let rMax = -1;
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const mx = Math.max(d[idx], d[idx + 1], d[idx + 2]);
        if (mx <= 26) {
          d[idx + 3] = 0;
        } else if (mx < 58) {
          d[idx + 3] = Math.round(((mx - 26) / 32) * 255);
        }
        if (d[idx + 3] > 10) {
          rCnt++;
          if (x < rMin) rMin = x;
          if (x > rMax) rMax = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      rowLit.push(rCnt);
      rowMinX.push(rMin);
      rowMaxX.push(rMax);
    }

    ctx.putImageData(imgData, 0, 0);

    // Deteksi celah baris kosong antara emblem dan teks "PT NUSA TOYOTETSU" di bawahnya
    if (maxY > minY) {
      const spanH = maxY - minY;
      const scanStart = minY + Math.round(spanH * 0.45);
      const scanEnd = minY + Math.round(spanH * 0.88);
      let gapY = -1;
      for (let sy = scanStart; sy <= scanEnd; sy++) {
        if (rowLit[sy] <= 1) {
          let hasTextBelow = false;
          for (let ty = sy + 1; ty <= maxY; ty++) {
            if (rowLit[ty] > 8) {
              hasTextBelow = true;
              break;
            }
          }
          if (hasTextBelow) {
            gapY = sy;
            break;
          }
        }
      }
      if (gapY > minY) {
        maxY = gapY - 1;
        while (maxY > minY && rowLit[maxY] === 0) maxY--;
      }
    }

    let minX = w;
    let maxX = -1;
    for (let ky = minY; ky <= maxY; ky++) {
      if (rowLit[ky] > 0) {
        if (rowMinX[ky] < minX) minX = rowMinX[ky];
        if (rowMaxX[ky] > maxX) maxX = rowMaxX[ky];
      }
    }

    if (maxX >= minX && maxY >= minY) {
      const pad = 4;
      const cx = Math.max(0, minX - pad);
      const cy = Math.max(0, minY - pad);
      const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
      const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);
      const c2 = document.createElement("canvas");
      c2.width = cw;
      c2.height = ch;
      const ctx2 = c2.getContext("2d");
      if (ctx2) {
        ctx2.drawImage(c, cx, cy, cw, ch, 0, 0, cw, ch);
        return c2.toDataURL("image/png");
      }
    }

    return c.toDataURL("image/png");
  } catch {
    return null;
  }
}

export function BrandLogo({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const widthParam = size === "sm" ? "w256" : "w400";
  const thumbParam = size === "sm" ? "w256" : "w400";
  const primaryUrl = `https://lh3.googleusercontent.com/d/${DRIVE_FILE_ID}=${widthParam}`;
  const fallbackUrl = `https://drive.google.com/thumbnail?id=${DRIVE_FILE_ID}&sz=${thumbParam}`;

  const [src, setSrc] = useState(primaryUrl);
  const [processed, setProcessed] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const handleLoad = () => {
    if (processed || !imgRef.current) return;
    const out = processLogoCanvas(imgRef.current);
    if (out) {
      setProcessed(true);
      setSrc(out);
    }
  };

  useEffect(() => {
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0 && !processed) {
      handleLoad();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleError = () => {
    if (!usedFallback) {
      setUsedFallback(true);
      setSrc(fallbackUrl);
    } else if (src !== "/icons/prms-icon-192.png") {
      setProcessed(true);
      setSrc("/icons/prms-icon-192.png");
    }
  };

  const sizeCls =
    size === "sm"
      ? "h-8 w-auto max-w-[105px]"
      : "h-11 w-auto max-w-[175px]";

  return (
    <div className={`relative inline-flex shrink-0 items-center ${className}`}>
      <span
        className={`pointer-events-none absolute rounded-full bg-blue-500/20 ${
          size === "sm" ? "-inset-1 blur-md" : "-inset-2 blur-xl"
        }`}
        aria-hidden="true"
      />
      <img
        ref={imgRef}
        src={src}
        crossOrigin={src.startsWith("http") ? "anonymous" : undefined}
        alt="Logo PT Nusa Toyotetsu"
        onLoad={handleLoad}
        onError={handleError}
        className={`relative object-contain ${sizeCls} ${
          processed ? "prms-logo-glow" : "prms-logo-blend prms-logo-glow"
        }`}
      />
    </div>
  );
}
