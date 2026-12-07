"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Search, Users } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import { formatDateTime } from "@/lib/format";
import type { CustomerResponse } from "@/lib/types";
import { SlideOverDrawer } from "@/components/SlideOverDrawer";
import { JsonViewer } from "@/components/JsonViewer";

export default function CustomersPage() {
  const { gatewayOptions } = useAuth();
  const [customers, setCustomers] = useState<CustomerResponse[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<CustomerResponse | null>(null);

  const fetchCustomers = useCallback(async () => {
    try {
      const res = await rupixoApi.listCustomers(gatewayOptions());
      setCustomers(res.data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to load customers."
      );
    } finally {
      setLoading(false);
    }
  }, [gatewayOptions]);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    await fetchCustomers();
  }, [fetchCustomers]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await rupixoApi.listCustomers(gatewayOptions());
        if (!active) return;
        setCustomers(res.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof RupixoApiError
            ? `${err.errorCode}: ${err.errorDescription}`
            : "Failed to load customers."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = customers.filter((c) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      c.id.toLowerCase().includes(q) ||
      (c.name ?? "").toLowerCase().includes(q) ||
      (c.email ?? "").toLowerCase().includes(q) ||
      (c.phone ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Customers
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-0.5">
            Merchant customer directory hydrated from GET /v1/merchants/customers
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone..."
              className="w-full rounded-lg bg-[#111115] border border-zinc-800 pl-8 pr-3 py-1.5 text-xs font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadCustomers()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-zinc-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-mono text-rose-300">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800/80 text-[11px] font-mono uppercase tracking-wider text-zinc-500 bg-zinc-950/60">
                <th className="px-4 py-3">Customer ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center font-mono text-zinc-500">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading customers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center font-mono text-zinc-500">
                    <Users className="w-4 h-4 inline mr-2 text-zinc-600" />
                    No customers found. Customers are created automatically when orders include customer details.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelected(c)}
                    className="hover:bg-zinc-900/60 cursor-pointer transition"
                  >
                    <td className="px-4 py-3 font-mono text-indigo-300">
                      {c.id.slice(0, 12)}...
                    </td>
                    <td className="px-4 py-3 text-zinc-200 font-medium">
                      {c.name || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-300">
                      {c.email || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-400">
                      {c.phone || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-500">
                      {formatDateTime(c.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SlideOverDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name || selected?.email || "Customer Profile"}
        subtitle={selected?.id}
      >
        {selected && <JsonViewer data={selected} title="Customer Record" />}
      </SlideOverDrawer>
    </div>
  );
}
