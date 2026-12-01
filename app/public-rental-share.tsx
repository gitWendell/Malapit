"use client";
import { useState } from "react";
import { Share2 } from "lucide-react";

export default function PublicRentalShare({ url, title }: { url: string; title: string }) {
  const [status, setStatus] = useState(""), [fallback, setFallback] = useState(false);
  async function share() {
    try {
      if (navigator.share) { await navigator.share({ title, url }); setStatus("Sharing opened."); return; }
      await navigator.clipboard.writeText(url); setStatus("Property link copied.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setFallback(true); setStatus("Copy the property link below.");
    }
  }
  return <div className="public-share"><button className="button secondary" onClick={share}><Share2 size={17} aria-hidden="true" />Share property</button><span role="status">{status}</span>{fallback && <label>Property link<input readOnly value={url} onFocus={e => e.target.select()} /></label>}</div>;
}
