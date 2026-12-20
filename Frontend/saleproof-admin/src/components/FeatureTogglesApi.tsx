"use client";

// Feature Toggles on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as FeatureToggles (demo mode, saved in the browser),
// but the switches are read from /features and a draft is saved to /features/draft. Publish Center makes it live.

import { useEffect, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { FEATURES, GROUPS, defaults } from "@/lib/features";
import { FEATURES_DRAFT_PATH, FEATURES_PATH, changedKeys, draftBody, valuesFrom, type FeaturesRes } from "@/lib/featuresApi";
import { canEdit, useRole } from "@/lib/permissions";
import { keys, useApiMutation, useApiQuery } from "@/lib/queries";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useUnsavedChanges } from "@/lib/useUnsavedChanges";
import { errorText } from "@/lib/usersApi";

const KEYS = FEATURES.map((f) => f.key);
const FEATURES_KEY = ["features"] as const;

export default function FeatureTogglesApi() {
  const role = useRole();
  const editable = canEdit(role);
  const [values, setValues] = useState<Record<string, boolean>>(defaults());
  const [query, setQuery] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  useAutoDismiss(msg, setMsg);
  const [ask, setAsk] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);

  const feats = useApiQuery<FeaturesRes>(FEATURES_KEY, FEATURES_PATH, { staleTime: 0 });
  const saveDraft = useApiMutation<FeaturesRes, { features: Record<string, boolean> }>("PUT", FEATURES_DRAFT_PATH, {
    invalidate: [FEATURES_KEY, keys.publish.all],
  });
  const dropDraft = useApiMutation<FeaturesRes, void>("DELETE", FEATURES_DRAFT_PATH, { invalidate: [FEATURES_KEY, keys.publish.all] });

  useEffect(() => {
    if (feats.data && !dirty) setValues(valuesFrom(feats.data));
  }, [feats.data, dirty]);

  if (feats.isPending) return <div className="card muted" aria-busy="true">Loading features...</div>;
  if (feats.isError || !feats.data) {
    return (
      <div className="card">
        <span role="alert" className="form-error">{errorText(feats.error, "Could not load the features.")}</span>{" "}
        <button type="button" className="btn" onClick={() => feats.refetch()}>Try again</button>
      </div>
    );
  }

  const live = feats.data.live;
  const changed = changedKeys(KEYS, values, live);
  const hasSavedDraft = feats.data.hasDraft;
  const onCount = FEATURES.filter((f) => values[f.key]).length;
  const adsOn = FEATURES.filter((f) => f.group === "Ad slots" && values[f.key]).length;
  const busy = saveDraft.isPending || dropDraft.isPending;

  function toggle(key: string) {
    if (!editable) return;
    setValues((v) => ({ ...v, [key]: !v[key] }));
    setMsg("");
    setErr("");
    setDirty(true);
  }

  async function save() {
    setErr("");
    try {
      const res = await saveDraft.mutateAsync(draftBody(KEYS, values, live));
      setValues(valuesFrom(res));
      setDirty(false);
      setMsg(res.hasDraft ? "Draft saved. Open Publish Center to make these changes live." : "Nothing differs from live, so no draft is kept.");
    } catch (e) {
      setErr(errorText(e, "Could not save the draft."));
    }
  }

  async function discard() {
    setErr("");
    try {
      if (hasSavedDraft) await dropDraft.mutateAsync();
      setValues(live);
      setDirty(false);
      setMsg("Changes discarded.");
    } catch (e) {
      setErr(errorText(e, "Could not discard the draft."));
    }
  }

  const q = query.trim().toLowerCase();

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="toggle" size={22} /></span>
          <div className="stat-value">{onCount}<span className="stat-of"> / {FEATURES.length}</span></div>
          <div className="stat-label">Features turned on</div>
        </div>
        <MiniStat label="Unsaved or draft changes" value={String(changed.length)} icon="clock" variant="plain" tone="light" />
        <MiniStat label="Ad slots on" value={String(adsOn)} icon="image" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="content-toolbar" style={{ marginBottom: 0 }}>
          <label className="search content-search">
            <Icon name="search" size={18} />
            <input type="search" placeholder="Search features..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
          </label>
          <div className="spacer" />
          <span className="muted" style={{ fontSize: 13 }}>{changed.length} changed</span>
          <button type="button" className="btn" disabled={!editable || busy || (changed.length === 0 && !hasSavedDraft && !dirty)} onClick={() => setAsk(true)}>Discard</button>
          <ConfirmDialog
            open={ask}
            danger
            title="Discard feature changes?"
            message="Unsaved switches and the saved feature draft will be removed."
            confirmLabel="Discard"
            onCancel={() => setAsk(false)}
            onConfirm={() => {
              setAsk(false);
              void discard();
            }}
          />
          <button type="button" className="btn btn-primary" disabled={!editable || busy || !dirty} onClick={() => void save()}>
            <Icon name="check" size={18} /> {saveDraft.isPending ? "Saving..." : "Save draft"}
          </button>
        </div>
        {!editable ? <p className="muted notice" style={{ margin: "12px 0 0" }}>You can look at the features but not change them (Viewer).</p> : null}
        {err ? <p role="alert" className="form-error" style={{ margin: "12px 0 0" }}>{err}</p> : null}
        {msg ? <p role="status" className="muted notice" style={{ margin: "12px 0 0" }}>{msg}</p> : null}
      </div>

      <div className="feat-groups">
        {GROUPS.map((g) => {
          const items = FEATURES.filter(
            (f) => f.group === g.key && (!q || f.label.toLowerCase().includes(q) || f.desc.toLowerCase().includes(q)),
          );
          if (items.length === 0) return null;
          return (
            <div key={g.key} className="card">
              <div className="card-head">
                <div className="feat-head">
                  <span className="card-icon" style={{ marginBottom: 0 }}><Icon name={g.icon} size={22} /></span>
                  <div>
                    <h3>{g.key}</h3>
                    <span className="muted">{g.desc}</span>
                  </div>
                </div>
              </div>
              <ul className="feat-list">
                {items.map((f) => {
                  const on = !!values[f.key];
                  const isChanged = on !== !!live[f.key];
                  return (
                    <li key={f.key} className="feat-row">
                      <div className="feat-text">
                        <strong>{f.label}</strong>
                        <span className="muted">{f.desc}</span>
                      </div>
                      {isChanged ? <span className="badge badge-draft">Changed</span> : null}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={f.label}
                        disabled={!editable}
                        className={"switch" + (on ? " on" : "")}
                        onClick={() => toggle(f.key)}
                      >
                        <span className="knob" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {q && FEATURES.every((f) => !f.label.toLowerCase().includes(q) && !f.desc.toLowerCase().includes(q)) ? (
        <p className="muted empty">No features match.</p>
      ) : null}
    </>
  );
}