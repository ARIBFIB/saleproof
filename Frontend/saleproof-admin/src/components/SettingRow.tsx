"use client";

import type { ReactNode } from "react";

// One row in a settings list: title, short description, On/Off badge and a control on the right.
// Use it everywhere a setting has a switch, so all settings look and behave the same.
export default function SettingRow({
  title,
  desc,
  on,
  details,
  control,
}: {
  title: string;
  desc: string;
  on: boolean;
  details?: ReactNode;
  control: ReactNode;
}) {
  return (
    <li className="feat-row">
      <div className="feat-text">
        <strong>{title}</strong>
        <span className="muted">{desc}</span>
        {details}
      </div>
      <span className={"badge " + (on ? "badge-live" : "badge-muted")}>{on ? "On" : "Off"}</span>
      {control}
    </li>
  );
}