"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { setModule, type OptionalModule } from "@/lib/modules";

// Shown instead of a page whose tool is turned off.
export default function ModuleOffCard({ item, canEnable }: { item: OptionalModule; canEnable: boolean }) {
  return (
    <div className="card module-off">
      <span className="card-icon"><Icon name={item.icon} size={22} /></span>
      <h2>{item.label} is turned off</h2>
      <p className="muted" style={{ margin: 0 }}>{item.desc}</p>
      <ul className="muted">
        {item.adds.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
      <p className="muted" style={{ margin: 0 }}>
        Turning it on keeps everything you saved before. You can turn it off again in Settings.
      </p>
      <div className="actions">
        {canEnable ? (
          <button type="button" className="btn btn-primary" onClick={() => setModule(item.id, true)}>
            Enable {item.label}
          </button>
        ) : (
          <span className="muted">Ask an Owner to turn it on.</span>
        )}
        <Link href="/settings" className="btn">Open Settings</Link>
      </div>
    </div>
  );
}