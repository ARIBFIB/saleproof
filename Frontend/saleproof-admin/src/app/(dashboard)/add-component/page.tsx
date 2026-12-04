"use client";

import { useState } from "react";
import AddComponent from "@/components/AddComponent";
import ComponentLibrary from "@/components/ComponentLibrary";
import PageHeader from "@/components/PageHeader";
import type { ComponentRecord } from "@/lib/componentStore";

export default function AddComponentPage() {
  const [tab, setTab] = useState<"add" | "library">("add");
  const [editing, setEditing] = useState<ComponentRecord | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <>
      <PageHeader
        title="Add Component"
        desc="Paste a prompt copied from 21st.dev: a preview is built and the component is added automatically."
      />
      <p className="muted notice">
        Only run code from a source you trust. The preview runs in an isolated frame, but it still loads packages from the internet.
      </p>

      <div className="tabs" style={{ marginBottom: 16, width: "fit-content" }}>
        <button
          type="button"
          className={"tab" + (tab === "add" ? " active" : "")}
          onClick={() => {
            setEditing(null);
            setTab("add");
          }}
        >
          {editing ? "Edit" : "Add"}
        </button>
        <button type="button" className={"tab" + (tab === "library" ? " active" : "")} onClick={() => setTab("library")}>
          Library
        </button>
      </div>

      {tab === "add" ? (
        <AddComponent
          editing={editing}
          onChanged={() => setReloadKey((k) => k + 1)}
          onSaved={() => {
            setReloadKey((k) => k + 1);
            setEditing(null);
            setTab("library");
          }}
          onCancelEdit={() => {
            setEditing(null);
            setTab("library");
          }}
        />
      ) : (
        <ComponentLibrary
          reloadKey={reloadKey}
          onEdit={(r) => {
            setEditing(r);
            setTab("add");
          }}
        />
      )}
    </>
  );
}