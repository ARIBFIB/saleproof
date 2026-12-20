"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { ConfigProvider, theme as antdTheme } from "antd";

// Reads the admin theme (data-theme on <html>, else the OS setting) so Ant Design
// switches light / dark together with the rest of the admin.
function readDark(): boolean {
  if (typeof document === "undefined") return false;
  const t = document.documentElement.getAttribute("data-theme");
  if (t === "dark") return true;
  if (t === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export default function AntdProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const sync = () => setDark(readDark());
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", sync);
    return () => {
      mo.disconnect();
      mq.removeEventListener("change", sync);
    };
  }, []);

  return (
    <AntdRegistry>
      <ConfigProvider
        theme={{
          algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          token: {
            borderRadius: 8,
            colorPrimary: dark ? "#90caf9" : "#1565c0",
            colorBorder: dark ? "#3b4a78" : "#c3ccd9",
            colorBorderSecondary: dark ? "#3b4a78" : "#c3ccd9",
            colorBgContainer: dark ? "#172041" : "#ffffff",
            colorBgElevated: dark ? "#172041" : "#ffffff",
            colorTextSecondary: dark ? "#a9b4cf" : "#4a5568",
          },
        }}
      >
        {children}
      </ConfigProvider>
    </AntdRegistry>
  );
}
