"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

export function JsonViewer({
  data,
  title,
  maxHeight = "max-h-72",
}: {
  data: unknown;
  title?: string;
  maxHeight?: string;
}) {
  const [copied, setCopied] = useState(false);
  const formatted =
    typeof data === "string" ? data : (JSON.stringify(data, null, 2) ?? "null");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-100 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-zinc-800/80 bg-zinc-900/60 text-[11px] text-zinc-400">
        <span className="font-mono uppercase tracking-wider">{title ?? "JSON"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100 transition font-mono"
        >
          {copied ? (
            <Check className="w-3 h-3 text-emerald-400" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
          {copied ? "copied" : "copy"}
        </button>
      </div>
      <pre
        className={`p-3 text-xs font-mono overflow-auto ${maxHeight} leading-relaxed text-zinc-300`}
      >
        {formatted}
      </pre>
    </div>
  );
}
