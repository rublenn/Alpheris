"use client";

import { useActionState } from "react";
import { findGooglePlace, saveGooglePlace, type PlaceSearchState } from "@/actions/admin";
import { AdminForm } from "./AdminForm";
import { inputClass, labelClass } from "./ui";

/** Search Google for the shop's listing and connect it, so its real reviews show on the homepage. */
export function GooglePlacePicker({ current }: { current: string }) {
  const [state, search, busy] = useActionState<PlaceSearchState, FormData>(findGooglePlace, {});

  return (
    <div className="mt-4 grid gap-5">
      <form action={search} className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <label htmlFor="g-q" className={labelClass}>Find your shop on Google</label>
          <input id="g-q" name="q" required minLength={3} maxLength={120} placeholder="PlyMall Purvanchal Panels, Lucknow" className={inputClass} />
        </div>
        <button disabled={busy} className="h-11 bg-ink px-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-white disabled:opacity-50">
          {busy ? "Searching…" : "Search"}
        </button>
      </form>
      {state.error && <p role="alert" className="text-[13px] text-red-700">{state.error}</p>}

      {state.matches && (
        <ul className="grid gap-3">
          {state.matches.map((m) => (
            <li key={m.id} className="border border-line p-4">
              <p className="font-semibold text-ink">{m.name}</p>
              <p className="text-[13px] text-muted">{m.address}</p>
              <AdminForm action={saveGooglePlace} submitLabel={m.id === current ? "Connected" : "Use this listing"} className="mt-1">
                <input type="hidden" name="place_id" value={m.id} />
              </AdminForm>
            </li>
          ))}
        </ul>
      )}

      {current && (
        <AdminForm action={saveGooglePlace} submitLabel="Disconnect Google reviews" confirmText="Stop showing Google reviews on the website?">
          <input type="hidden" name="place_id" value="" />
        </AdminForm>
      )}
    </div>
  );
}
