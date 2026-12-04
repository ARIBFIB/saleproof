// Stylesheet for every button design (plain CSS, no Tailwind needed).
// Dark mode: put data-spb-mode="dark" (or "system") on the page root / any wrapper.
// Colors come from CSS variables set by buttonVars() in src/lib/buttons.ts.

import type { ButtonDesignId } from "@/lib/buttons";

// Dark rules apply when an ancestor says dark, or says system and the device is dark.
const dk = (sel: string, rules: string) =>
  `[data-spb-mode="dark"] ${sel}{${rules}}@media (prefers-color-scheme:dark){[data-spb-mode="system"] ${sel}{${rules}}}`;

const A = "var(--spb-accent,#673ab7)";
const ON = "var(--spb-on-accent,#fff)";
const mix = (pct: number, other: string) => `color-mix(in srgb,${A} ${pct}%,${other})`;

const BASE =
  `.spb{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;margin:0;border:0;background:none;cursor:pointer;` +
  `font-family:var(--spb-font,inherit);font-weight:var(--spb-weight,500);font-size:var(--spb-fs,14px);line-height:1.2;` +
  `text-transform:var(--spb-tt,none);letter-spacing:var(--spb-ls,0);white-space:nowrap;text-decoration:none;color:inherit;-webkit-tap-highlight-color:transparent}` +
  `.spb:focus-visible{outline:2px solid ${A};outline-offset:3px}` +
  `.spb:disabled,.spb[aria-disabled="true"]{opacity:.5;cursor:not-allowed;pointer-events:none}`;

// ---------- Classic ----------
const CLASSIC =
  `.spb-classic{padding:var(--spb-py,10px) var(--spb-px,18px);border:1px solid transparent;border-radius:var(--spb-r,8px);` +
  `transition:background .15s ease,border-color .15s ease,filter .15s ease,transform .08s ease}` +
  `.spb-classic:active{transform:translateY(1px)}` +
  `.spb-classic.spb-v-primary{background:${A};color:${ON}}` +
  `.spb-classic.spb-v-primary:hover{filter:brightness(.9)}` +
  `.spb-classic.spb-v-secondary{background:#fff;color:#121926;border-color:#d0d5dd}` +
  `.spb-classic.spb-v-secondary:hover{background:#f2f4f7}` +
  `.spb-classic.spb-v-accent{background:${mix(14, "transparent")};color:${A};border-color:${mix(40, "transparent")}}` +
  `.spb-classic.spb-v-accent:hover{background:${mix(24, "transparent")}}` +
  `.spb-classic.spb-v-danger{background:#e53935;color:#fff}` +
  `.spb-classic.spb-v-danger:hover{filter:brightness(.9)}` +
  `.spb-classic.spb-v-minimal{background:transparent;color:inherit}` +
  `.spb-classic.spb-v-minimal:hover{background:rgba(127,127,127,.16)}` +
  dk(".spb-classic.spb-v-secondary", "background:#1f2937;color:#f2f4f7;border-color:#3a4357") +
  dk(".spb-classic.spb-v-secondary:hover", "background:#2a3447") +
  dk(".spb-classic.spb-v-accent", `color:${mix(70, "#fff")}`);

// ---------- Texture (layered gradient) ----------
const TEXTURE =
  `.spb-texture{padding:1px;border-style:solid;border-width:1px;border-color:var(--t-bd);background:var(--t-ob);border-radius:var(--spb-r,12px);transition:border-color .3s ease}` +
  `.spb-texture .spb-in{box-sizing:border-box;width:100%;display:flex;align-items:center;justify-content:center;gap:8px;` +
  `padding:var(--spb-py,10px) var(--spb-px,18px);border-radius:calc(var(--spb-r,12px) - 2px);background:var(--t-ib);color:var(--t-fg);transition:background .3s ease}` +
  `.spb-texture:hover .spb-in{background:var(--t-ibh,var(--t-ib))}` +
  `.spb-texture:active .spb-in{background:var(--t-iba,var(--t-ib))}` +
  // primary
  `.spb-texture.spb-v-primary{--t-bd:rgba(0,0,0,.1);--t-ob:linear-gradient(to bottom,rgba(0,0,0,.7),#000);--t-ib:linear-gradient(to bottom,#262626,#000);` +
  `--t-ibh:linear-gradient(to bottom,#292524,rgba(38,38,38,.7));--t-iba:linear-gradient(#000,#000);--t-fg:rgba(255,255,255,.9)}` +
  // secondary
  `.spb-texture.spb-v-secondary{--t-bd:rgba(0,0,0,.2);--t-ob:rgba(255,255,255,.5);--t-ib:linear-gradient(to bottom,rgba(245,245,245,.8),rgba(229,229,229,.5));` +
  `--t-ibh:linear-gradient(to bottom,rgba(229,229,229,.4),rgba(212,212,212,.6));--t-iba:linear-gradient(to bottom,rgba(229,229,229,.6),rgba(212,212,212,.7));--t-fg:currentColor}` +
  // accent (uses the theme color)
  `.spb-texture.spb-v-accent{--t-bd:rgba(0,0,0,.1);--t-ob:linear-gradient(to bottom,${mix(60, "#fff")},${A});` +
  `--t-ib:linear-gradient(to bottom,${mix(78, "#fff")},${mix(88, "#000")});--t-ibh:linear-gradient(to bottom,${mix(70, "#fff")},${A});` +
  `--t-iba:linear-gradient(to bottom,${mix(74, "#fff")},${mix(82, "#000")});--t-fg:${ON}}` +
  // danger
  `.spb-texture.spb-v-danger{--t-bd:rgba(0,0,0,.1);--t-ob:linear-gradient(to bottom,#fca5a5,#ef4444);--t-ib:linear-gradient(to bottom,#f87171,#dc2626);` +
  `--t-ibh:linear-gradient(to bottom,#fb8a8a,#e53935);--t-iba:linear-gradient(to bottom,#ef5350,#c62828);--t-fg:#fff}` +
  // minimal
  `.spb-texture.spb-v-minimal{--t-bd:rgba(0,0,0,.2);--t-ob:rgba(255,255,255,.5);--t-ib:linear-gradient(to bottom,#fff,rgba(250,250,250,.5));` +
  `--t-ibh:linear-gradient(to bottom,rgba(250,250,250,.5),rgba(245,245,245,.6));--t-iba:linear-gradient(to bottom,rgba(245,245,245,.6),rgba(245,245,245,.9));--t-fg:currentColor}` +
  // dark
  dk(".spb-texture", "border-width:2px") +
  dk(
    ".spb-texture.spb-v-primary",
    "--t-bd:#000;--t-ob:linear-gradient(to bottom,#fff,rgba(255,255,255,.8));--t-ib:linear-gradient(to bottom,#e5e5e5,#fafafa);" +
      "--t-ibh:linear-gradient(to bottom,#e7e5e4,#e5e5e5);--t-iba:linear-gradient(to bottom,#d6d3d1,#d4d4d4);--t-fg:rgba(0,0,0,.8)"
  ) +
  dk(
    ".spb-texture.spb-v-secondary",
    "--t-bd:#0a0a0a;--t-ob:rgba(82,82,82,.5);--t-ib:linear-gradient(to bottom,#262626,rgba(64,64,64,.5));" +
      "--t-ibh:linear-gradient(to bottom,#404040,rgba(64,64,64,.6));--t-iba:linear-gradient(to bottom,#262626,#404040)"
  ) +
  dk(".spb-texture.spb-v-accent", "--t-bd:#0a0a0a") +
  dk(".spb-texture.spb-v-danger", "--t-bd:#0a0a0a") +
  dk(
    ".spb-texture.spb-v-minimal",
    "--t-bd:#0a0a0a;--t-ob:rgba(82,82,82,.8);--t-ib:linear-gradient(to bottom,#262626,rgba(64,64,64,.5));" +
      "--t-ibh:linear-gradient(to bottom,#404040,rgba(64,64,64,.6));--t-iba:linear-gradient(to bottom,#262626,#404040)"
  );

// ---------- Geist (minimal black / white) ----------
const GEIST =
  `.spb-geist{padding:var(--spb-py,10px) var(--spb-px,18px);border:1px solid transparent;border-radius:var(--spb-r,6px);transition:background .15s ease,box-shadow .15s ease}` +
  `.spb-geist:focus-visible{outline:0;box-shadow:0 0 0 2px #fff,0 0 0 4px ${A}}` +
  `.spb-geist.spb-v-primary{background:#171717;color:#fff}` +
  `.spb-geist.spb-v-primary:hover{background:#383838}` +
  `.spb-geist.spb-v-secondary{background:#fff;color:#171717;border-color:rgba(0,0,0,.08)}` +
  `.spb-geist.spb-v-secondary:hover{background:rgba(0,0,0,.08)}` +
  `.spb-geist.spb-v-accent{background:${A};color:${ON}}` +
  `.spb-geist.spb-v-accent:hover{filter:brightness(.9)}` +
  `.spb-geist.spb-v-danger{background:#ea001d;color:#f5f5f5}` +
  `.spb-geist.spb-v-danger:hover{background:#ae292f}` +
  `.spb-geist.spb-v-minimal{background:#fff;color:#171717}` +
  `.spb-geist.spb-v-minimal:hover{background:rgba(0,0,0,.08)}` +
  dk(".spb-geist:focus-visible", `box-shadow:0 0 0 2px #0a0a0a,0 0 0 4px ${A}`) +
  dk(".spb-geist.spb-v-primary", "background:#ededed;color:#0a0a0a") +
  dk(".spb-geist.spb-v-primary:hover", "background:#cccccc") +
  dk(".spb-geist.spb-v-secondary", "background:#171717;color:#ededed;border-color:rgba(255,255,255,.14)") +
  dk(".spb-geist.spb-v-secondary:hover", "background:rgba(255,255,255,.09)") +
  dk(".spb-geist.spb-v-danger", "background:#e2162a;color:#fff") +
  dk(".spb-geist.spb-v-danger:hover", "background:#ff565f") +
  dk(".spb-geist.spb-v-minimal", "background:#171717;color:#ededed") +
  dk(".spb-geist.spb-v-minimal:hover", "background:rgba(255,255,255,.09)");

// ---------- Shiny (animated glowing edge) ----------
const SHINY =
  `@property --spb-ga{syntax:"<angle>";initial-value:0deg;inherits:false}` +
  `@property --spb-gao{syntax:"<angle>";initial-value:0deg;inherits:false}` +
  `@property --spb-gp{syntax:"<percentage>";initial-value:5%;inherits:false}` +
  `@property --spb-gs{syntax:"<color>";initial-value:white;inherits:false}` +
  `.spb-shiny{--animation:spb-ga linear infinite;--duration:3s;--shadow-size:2px;--transition:.8s cubic-bezier(.25,1,.5,1);` +
  `isolation:isolate;position:relative;overflow:hidden;outline-offset:4px;` +
  `padding:calc(var(--spb-py,10px) + 6px) calc(var(--spb-px,18px) + 10px);border:1px solid transparent;border-radius:var(--spb-r,32px);` +
  `color:var(--gleam-label);` +
  `background:linear-gradient(var(--gleam-base),var(--gleam-base)) padding-box,` +
  `conic-gradient(from calc(var(--spb-ga) - var(--spb-gao)),transparent,var(--gleam-accent) var(--spb-gp),var(--spb-gs) calc(var(--spb-gp) * 2),var(--gleam-accent) calc(var(--spb-gp) * 3),transparent calc(var(--spb-gp) * 4)) border-box;` +
  `box-shadow:inset 0 0 0 1px var(--gleam-inset);transition:var(--transition);transition-property:--spb-gao,--spb-gp,--spb-gs}` +
  `.spb-shiny::before,.spb-shiny::after,.spb-shiny>span::before{content:"";pointer-events:none;position:absolute;inset-inline-start:50%;inset-block-start:50%;translate:-50% -50%;z-index:-1}` +
  `.spb-shiny:active{translate:0 1px}` +
  `.spb-shiny::before{--size:calc(100% - var(--shadow-size) * 3);--position:2px;--space:calc(var(--position) * 2);width:var(--size);height:var(--size);` +
  `background:radial-gradient(circle at var(--position) var(--position),white calc(var(--position) / 4),transparent 0) padding-box;background-size:var(--space) var(--space);background-repeat:space;` +
  `mask-image:conic-gradient(from calc(var(--spb-ga) + 45deg),black,transparent 10% 90%,black);border-radius:inherit;opacity:.4;z-index:-1}` +
  `.spb-shiny::after{--animation:spb-shimmer linear infinite;width:100%;aspect-ratio:1;background:linear-gradient(-50deg,transparent,var(--gleam-accent),transparent);` +
  `mask-image:radial-gradient(circle at bottom,transparent 40%,black);opacity:.6}` +
  `.spb-shiny>span{position:relative;z-index:1}` +
  `.spb-shiny>span::before{--size:calc(100% + 1rem);width:var(--size);height:var(--size);box-shadow:inset 0 -1ex 2rem 4px var(--gleam-accent);opacity:0;` +
  `transition:opacity var(--transition);animation:calc(var(--duration) * 1.5) spb-breathe linear infinite}` +
  `.spb-shiny,.spb-shiny::before,.spb-shiny::after{animation:var(--animation) var(--duration),var(--animation) calc(var(--duration) / 0.4) reverse paused;animation-composition:add}` +
  `.spb-shiny:is(:hover,:focus-visible){--spb-gp:20%;--spb-gao:95deg;--spb-gs:var(--gleam-accent-soft)}` +
  `.spb-shiny:is(:hover,:focus-visible),.spb-shiny:is(:hover,:focus-visible)::before,.spb-shiny:is(:hover,:focus-visible)::after{animation-play-state:running}` +
  `.spb-shiny:is(:hover,:focus-visible)>span::before{opacity:1}` +
  `@keyframes spb-ga{to{--spb-ga:360deg}}` +
  `@keyframes spb-shimmer{to{rotate:360deg}}` +
  `@keyframes spb-breathe{from,to{scale:1}50%{scale:1.2}}` +
  `@media (prefers-reduced-motion:reduce){.spb-shiny,.spb-shiny::before,.spb-shiny::after,.spb-shiny>span::before{animation:none!important}` +
  `.spb-shiny:is(:hover,:focus-visible),.spb-shiny:is(:hover,:focus-visible)::before,.spb-shiny:is(:hover,:focus-visible)::after{animation-play-state:paused!important}` +
  `.spb-shiny:is(:hover,:focus-visible)>span::before{opacity:0}.spb-shiny{transition:none}}` +
  `.spb-shiny.spb-v-primary{--gleam-base:#000;--gleam-inset:#1a1818;--gleam-label:#fff;--gleam-accent:${A};--gleam-accent-soft:${mix(60, "#fff")}}` +
  `.spb-shiny.spb-v-secondary{--gleam-base:#fff;--gleam-inset:#e5e5e5;--gleam-label:#111;--gleam-accent:${A};--gleam-accent-soft:${mix(60, "#fff")}}` +
  `.spb-shiny.spb-v-accent{--gleam-base:${A};--gleam-inset:${mix(80, "#000")};--gleam-label:${ON};--gleam-accent:#fff;--gleam-accent-soft:rgba(255,255,255,.75)}` +
  `.spb-shiny.spb-v-danger{--gleam-base:#000;--gleam-inset:#1a1818;--gleam-label:#fff;--gleam-accent:#ef4444;--gleam-accent-soft:#fca5a5}` +
  `.spb-shiny.spb-v-minimal{--gleam-base:#f4f4f5;--gleam-inset:#e4e4e7;--gleam-label:#18181b;--gleam-accent:#a1a1aa;--gleam-accent-soft:#71717a}` +
  dk(".spb-shiny.spb-v-secondary", "--gleam-base:#1a1a1a;--gleam-inset:#2e2e2e;--gleam-label:#fff") +
  dk(".spb-shiny.spb-v-minimal", "--gleam-base:#27272a;--gleam-inset:#3f3f46;--gleam-label:#fafafa");

// ---------- Gradient outline ("figma") ----------
const FIGMA =
  `.spb-figma{padding:var(--spb-py,10px) var(--spb-px,18px);border:1px solid transparent;border-radius:var(--spb-r,6px);` +
  `background:linear-gradient(var(--f-bg),var(--f-bg)) padding-box,var(--f-bd) border-box;color:var(--f-fg);transition:box-shadow .2s ease,transform .08s ease}` +
  `.spb-figma:hover{box-shadow:0 4px 16px var(--f-glow)}` +
  `.spb-figma:active{transform:translateY(1px)}` +
  `.spb-figma.spb-v-primary{--f-bg:#fff;--f-fg:#0a0a0a;--f-bd:linear-gradient(90deg,#F24E1E,#A259FF,#1ABCFE);--f-glow:rgba(162,89,255,.28)}` +
  `.spb-figma.spb-v-secondary{--f-bg:#fff;--f-fg:#0a0a0a;--f-bd:linear-gradient(#d4d4d8,#d4d4d8);--f-glow:rgba(0,0,0,.12)}` +
  `.spb-figma.spb-v-accent{--f-bg:#fff;--f-fg:${A};--f-bd:linear-gradient(90deg,${A},${mix(45, "#fff")});--f-glow:${mix(30, "transparent")}}` +
  `.spb-figma.spb-v-danger{--f-bg:#fff;--f-fg:#dc2626;--f-bd:linear-gradient(90deg,#ef4444,#f97316);--f-glow:rgba(239,68,68,.28)}` +
  `.spb-figma.spb-v-minimal{--f-bg:transparent;--f-fg:currentColor;--f-bd:linear-gradient(transparent,transparent);--f-glow:rgba(127,127,127,.2)}` +
  dk(".spb-figma.spb-v-primary", "--f-bg:#0a0a0a;--f-fg:#fafafa") +
  dk(".spb-figma.spb-v-secondary", "--f-bg:#0a0a0a;--f-fg:#fafafa;--f-bd:linear-gradient(#3f3f46,#3f3f46)") +
  dk(".spb-figma.spb-v-accent", `--f-bg:#0a0a0a;--f-fg:${mix(70, "#fff")}`) +
  dk(".spb-figma.spb-v-danger", "--f-bg:#0a0a0a;--f-fg:#f87171");

// ---------- Arrow Fill (arrow circle grows to fill the button) ----------
const ARROW =
  `.spb-arrow{--ic:2em;--ir:.3em;--cy:calc((100% - var(--ic)) / 2);--ease:cubic-bezier(.785,.135,.15,.86);position:relative;overflow:hidden;` +
  `padding:var(--spb-py,10px) calc(var(--ic) + var(--ir) + 1em) var(--spb-py,10px) calc(var(--spb-px,18px) + .4em);` +
  `border:1px solid var(--a-bd,var(--a-bg));border-radius:var(--spb-r,999px);background:var(--a-bg);color:var(--a-fg)}` +
  `.spb-arrow .spb-lbl{position:relative;z-index:1}` +
  `.spb-arrow .spb-fillbg{position:absolute;z-index:2;pointer-events:none;border-radius:var(--spb-r,999px);background:var(--a-fill);` +
  `inset:var(--cy) var(--ir) var(--cy) calc(100% - var(--ir) - var(--ic));transition:inset .45s var(--ease)}` +
  `.spb-arrow .spb-ov{position:absolute;inset:0;z-index:2;pointer-events:none;display:flex;align-items:center;` +
  `padding:0 calc(var(--ic) + var(--ir) + 1em) 0 calc(var(--spb-px,18px) + .4em);color:var(--a-ffg);` +
  `clip-path:inset(var(--cy) var(--ir) var(--cy) calc(100% - var(--ir) - var(--ic)));transition:clip-path .45s var(--ease)}` +
  `.spb-arrow .spb-circ{position:absolute;z-index:3;pointer-events:none;right:var(--ir);top:50%;width:var(--ic);height:var(--ic);transform:translateY(-50%);` +
  `border-radius:var(--spb-r,999px);overflow:hidden;background:var(--a-fill);color:var(--a-ffg)}` +
  `.spb-arrow .spb-circ svg{position:absolute;left:50%;top:50%;width:1.1em;height:1.1em;transition:transform .45s var(--ease)}` +
  `.spb-arrow .spb-circ .a1{transform:translate(-170%,-50%) scale(0)}` +
  `.spb-arrow .spb-circ .a2{transform:translate(-50%,-50%) scale(1)}` +
  `.spb-arrow:is(:hover,:focus-visible,:active) .spb-fillbg{inset:0}` +
  `.spb-arrow:is(:hover,:focus-visible,:active) .spb-ov{clip-path:inset(0 0 0 0)}` +
  `.spb-arrow:is(:hover,:focus-visible,:active) .spb-circ .a1{transform:translate(-50%,-50%) scale(1)}` +
  `.spb-arrow:is(:hover,:focus-visible,:active) .spb-circ .a2{transform:translate(70%,-50%) scale(0)}` +
  `@media (prefers-reduced-motion:reduce){.spb-arrow .spb-fillbg,.spb-arrow .spb-ov,.spb-arrow .spb-circ svg{transition:none}}` +
  `.spb-arrow.spb-v-primary{--a-bg:${A};--a-fg:${ON};--a-fill:#fff;--a-ffg:${A}}` +
  `.spb-arrow.spb-v-secondary{--a-bg:#fff;--a-fg:#111;--a-fill:#111;--a-ffg:#fff;--a-bd:#d0d5dd}` +
  `.spb-arrow.spb-v-accent{--a-bg:#111827;--a-fg:#fff;--a-fill:${A};--a-ffg:${ON}}` +
  `.spb-arrow.spb-v-danger{--a-bg:#e53935;--a-fg:#fff;--a-fill:#fff;--a-ffg:#e53935}` +
  `.spb-arrow.spb-v-minimal{--a-bg:transparent;--a-fg:currentColor;--a-fill:#111;--a-ffg:#fff;--a-bd:rgba(127,127,127,.5)}` +
  dk(".spb-arrow.spb-v-secondary", "--a-bg:#171717;--a-fg:#fafafa;--a-fill:#fafafa;--a-ffg:#111;--a-bd:#2e2e2e") +
  dk(".spb-arrow.spb-v-minimal", "--a-fill:#fafafa;--a-ffg:#111");

// ---------- Glow (the animation itself is drawn by GlowCore.tsx) ----------
const GLOW =
  `.spb.spb-glow{padding:calc(var(--spb-py,10px) + 4px) calc(var(--spb-px,18px) + 12px);border-radius:var(--spb-r,9999px);background:#000;color:#fff;` +
  `font-family:var(--spb-font,inherit);font-size:var(--spb-fs,14px);font-weight:var(--spb-weight,500);text-transform:var(--spb-tt,none)}`;

// ---------- Flame (fire follows the mouse; the small script is in DesignButton) ----------
const FLAME =
  `.spb-flame{--fl-hot:255,214,130;--fl-core:255,106,45;--fl-edge:255,45,85;position:relative;isolation:isolate;` +
  `padding:var(--spb-py,10px) calc(var(--spb-px,18px) + 14px);border-radius:var(--spb-r,999px);color:var(--fl-fg)}` +
  `.spb-flame .spb-fl-glow{position:absolute;inset:-6px;z-index:0;pointer-events:none;border-radius:inherit;` +
  `background:radial-gradient(ellipse 44% 85% at var(--fp,88%) 50%,rgba(var(--fl-hot),1) 0%,rgba(var(--fl-core),.95) 28%,rgba(var(--fl-edge),.5) 50%,rgba(var(--fl-edge),.12) 68%,transparent 80%);` +
  `filter:blur(7px) saturate(1.4);opacity:var(--fe,0);transition:opacity .18s ease-out}` +
  `.spb-flame .spb-fl-clip{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none;border-radius:inherit;background:var(--fl-base)}` +
  `.spb-flame .spb-fl-b1,.spb-flame .spb-fl-b2{position:absolute;top:50%;border-radius:50%;opacity:0;transition:opacity .15s ease-out}` +
  `.spb-flame .spb-fl-b1{width:121px;height:121px;left:calc(var(--fx,50%) - 60.5px);transform:translateY(-50%);` +
  `background:radial-gradient(50% 50% at 50% 50%,#FFFFF5 3.5%,rgba(var(--fl-core),1) 26.5%,#FFDA9F 37.5%,rgba(var(--fl-core),.5) 49%,rgba(var(--fl-edge),0) 92.5%)}` +
  `.spb-flame .spb-fl-b2{width:204px;height:103px;left:calc(var(--fx,50%) - 102px);transform:translateY(-50%);filter:blur(5px);` +
  `background:radial-gradient(43.3% 44.23% at 50% 49.51%,#FFFFF7 29%,#FFFACD 48.5%,#F4D2BF 60.71%,rgba(214,211,210,0) 100%)}` +
  `.spb-flame:is(:hover,:focus-visible) .spb-fl-b1,.spb-flame:is(:hover,:focus-visible) .spb-fl-b2{opacity:1}` +
  `.spb-flame:focus-visible .spb-fl-glow{opacity:.8}` +
  `.spb-flame .spb-fl-t{position:relative;z-index:2;display:inline-flex;align-items:center;gap:8px}` +
  `.spb-flame .spb-fl-ar{width:1em;height:1em}` +
  `@media (prefers-reduced-motion:reduce){.spb-flame .spb-fl-glow,.spb-flame .spb-fl-b1,.spb-flame .spb-fl-b2{transition:none}}` +
  `.spb-flame.spb-v-primary{--fl-base:linear-gradient(100deg,#cfcfcf 0%,#d6d6d6 40%,#e4e2e0 70%,#f0eeec 100%);--fl-fg:#5a250a}` +
  `.spb-flame.spb-v-secondary{--fl-base:linear-gradient(100deg,#1c1c1c,#2b2b2b,#1c1c1c);--fl-fg:#ffd9b8}` +
  `.spb-flame.spb-v-accent{--fl-base:linear-gradient(100deg,${mix(28, "#fff")},${mix(14, "#fff")});--fl-fg:${mix(55, "#000")}}` +
  `.spb-flame.spb-v-danger{--fl-base:linear-gradient(100deg,#fecaca,#fca5a5);--fl-fg:#7f1d1d}` +
  `.spb-flame.spb-v-minimal{--fl-base:rgba(127,127,127,.16);--fl-fg:currentColor}` +
  dk(".spb-flame.spb-v-primary", "--fl-base:linear-gradient(100deg,#2a2a2a,#3a3a3a,#2a2a2a);--fl-fg:#ffd9b8");

// ---------- Liquid Metal (CSS version: a turning silver ring, no WebGL needed) ----------
const METAL =
  `@property --spb-ma{syntax:"<angle>";initial-value:0deg;inherits:false}` +
  `.spb-metal{--m-a:#fff;--m-b:#9a9a9a;--m-c:#4a4a4a;--m-in:linear-gradient(180deg,#202020,#000);--m-fg:#d9d9d9;--m-dur:6s;` +
  `padding:calc(var(--spb-py,10px) + 2px) calc(var(--spb-px,18px) + 12px);border:2px solid transparent;border-radius:var(--spb-r,999px);color:var(--m-fg);` +
  `background:var(--m-in) padding-box,conic-gradient(from var(--spb-ma),var(--m-b),var(--m-a),var(--m-c),var(--m-a),var(--m-c),var(--m-a),var(--m-b)) border-box;` +
  `box-shadow:0 8px 14px rgba(0,0,0,.18),0 2px 4px rgba(0,0,0,.2);text-shadow:0 1px 2px rgba(0,0,0,.5);` +
  `animation:spb-metal var(--m-dur) linear infinite;transition:transform .2s ease,box-shadow .2s ease,filter .2s ease}` +
  `.spb-metal:hover{--m-dur:2.4s;filter:brightness(1.12);box-shadow:0 12px 20px rgba(0,0,0,.2),0 3px 6px rgba(0,0,0,.2)}` +
  `.spb-metal:active{transform:translateY(1px) scale(.98);box-shadow:0 1px 3px rgba(0,0,0,.3)}` +
  `@keyframes spb-metal{to{--spb-ma:360deg}}` +
  `@media (prefers-reduced-motion:reduce){.spb-metal{animation:none}}` +
  `.spb-metal.spb-v-secondary{--m-a:#fff3b0;--m-b:#c9a227;--m-c:#6b520b;--m-fg:#f5e7a8}` +
  `.spb-metal.spb-v-accent{--m-a:${mix(35, "#fff")};--m-b:${A};--m-c:${mix(55, "#000")};--m-fg:#fff}` +
  `.spb-metal.spb-v-danger{--m-a:#ffd0d0;--m-b:#ef4444;--m-c:#5a0000;--m-fg:#ffd9d9}` +
  `.spb-metal.spb-v-minimal{--m-a:#fff;--m-b:#c4c4c8;--m-c:#8a8a90;--m-in:linear-gradient(180deg,#fafafa,#e4e4e7);--m-fg:#18181b;text-shadow:none}` +
  dk(".spb-metal.spb-v-minimal", "--m-in:linear-gradient(180deg,#2a2a2a,#111);--m-fg:#fafafa");

// ---------- Liquid Glass (blur everywhere, wavy glass in browsers that support it) ----------
const LQ_LIGHT =
  "0 0 6px rgba(0,0,0,.03),0 2px 6px rgba(0,0,0,.08),inset 3px 3px .5px -3px rgba(0,0,0,.9),inset -3px -3px .5px -3px rgba(0,0,0,.85)," +
  "inset 1px 1px 1px -.5px rgba(0,0,0,.6),inset -1px -1px 1px -.5px rgba(0,0,0,.6),inset 0 0 6px 6px rgba(0,0,0,.12),inset 0 0 2px 2px rgba(0,0,0,.06),0 0 12px rgba(255,255,255,.15)";
const LQ_DARK =
  "0 0 8px rgba(0,0,0,.03),0 2px 6px rgba(0,0,0,.08),inset 3px 3px .5px -3.5px rgba(255,255,255,.09),inset -3px -3px .5px -3.5px rgba(255,255,255,.85)," +
  "inset 1px 1px 1px -.5px rgba(255,255,255,.6),inset -1px -1px 1px -.5px rgba(255,255,255,.6),inset 0 0 6px 6px rgba(255,255,255,.12),inset 0 0 2px 2px rgba(255,255,255,.06),0 0 12px rgba(0,0,0,.15)";
const LIQUID =
  `.spb-liquid{--lq-tint:transparent;--lq-fg:inherit;position:relative;isolation:isolate;` +
  `padding:calc(var(--spb-py,10px) + 4px) calc(var(--spb-px,18px) + 14px);border-radius:var(--spb-r,999px);color:var(--lq-fg);transition:transform .3s ease}` +
  `.spb-liquid:hover{transform:scale(1.05)}` +
  `.spb-liquid:active{transform:scale(.98)}` +
  `.spb-liquid .spb-lq{position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:inherit;background:var(--lq-tint);box-shadow:${LQ_LIGHT};` +
  `-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);backdrop-filter:url(#spb-glass)}` +
  `.spb-liquid .spb-lq-t{position:relative}` +
  `.spb-liquid .spb-lq-svg{position:absolute;width:0;height:0;overflow:hidden;pointer-events:none}` +
  `@media (prefers-reduced-motion:reduce){.spb-liquid{transition:none}}` +
  `.spb-liquid.spb-v-secondary{--lq-tint:rgba(127,127,127,.14)}` +
  `.spb-liquid.spb-v-accent{--lq-tint:${mix(20, "transparent")};--lq-fg:${A}}` +
  `.spb-liquid.spb-v-danger{--lq-tint:rgba(229,57,53,.16);--lq-fg:#c62828}` +
  `.spb-liquid.spb-v-minimal{--lq-tint:transparent}` +
  dk(".spb-liquid .spb-lq", `box-shadow:${LQ_DARK}`) +
  dk(".spb-liquid.spb-v-accent", `--lq-fg:${mix(70, "#fff")}`) +
  dk(".spb-liquid.spb-v-danger", "--lq-fg:#ff8a80");

// ---------- Join 3D (3D press, letters roll, arrow slides, splash lines) ----------
const JOIN =
  `.spb-join{--j-bg:#111;--j-fg:#fff;--j-ac:#f9c6fe;--j-sh:#000;--j-bd:transparent;position:relative;isolation:isolate;` +
  `padding:calc(var(--spb-py,10px) + 2px) calc(var(--spb-px,18px) + 14px);border:1px solid var(--j-bd);border-radius:var(--spb-r,999px);` +
  `background:var(--j-bg);color:var(--j-fg);box-shadow:0 4px 0 var(--j-sh),0 8px 14px rgba(0,0,0,.22);` +
  `transition:transform .12s ease,box-shadow .12s ease}` +
  `.spb-join:hover{transform:translateY(2px);box-shadow:0 2px 0 var(--j-sh),0 5px 10px rgba(0,0,0,.2)}` +
  `.spb-join:active{transform:translateY(4px);box-shadow:0 0 0 var(--j-sh),0 2px 4px rgba(0,0,0,.2)}` +
  `.spb-join .spb-j-path{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}` +
  `.spb-join .spb-j-path path{fill:none;stroke:var(--j-ac);stroke-width:2;stroke-linecap:round;stroke-dasharray:0 100;opacity:0}` +
  `.spb-join:is(:hover,:focus-visible) .spb-j-path path{opacity:1;stroke-dasharray:22 78;animation:spb-j-dash 1.6s linear infinite}` +
  `.spb-join .spb-j-splash{position:absolute;left:50%;top:50%;z-index:-1;width:155%;height:auto;aspect-ratio:342/208;transform:translate(-50%,-50%);overflow:visible;pointer-events:none}` +
  `.spb-join .spb-j-splash path{fill:none;stroke:var(--j-ac);stroke-width:3;stroke-linecap:round;stroke-dasharray:0 100;opacity:0}` +
  `.spb-join:is(:hover,:focus-visible) .spb-j-splash path{animation:spb-j-splash .7s ease-out forwards}` +
  `.spb-join .spb-j-content{position:relative;display:inline-flex;align-items:center;gap:.5em}` +
  `.spb-join .spb-j-txt{display:inline-grid}` +
  `.spb-join .spb-j-c{grid-area:1/1;display:inline-flex;white-space:pre}` +
  `.spb-join .spb-j-c>span{display:inline-block}` +
  `.spb-join .spb-j-s2>span{opacity:0}` +
  `.spb-join:is(:hover,:focus-visible) .spb-j-s1>span{animation:spb-j-out .28s ease forwards;animation-delay:calc(var(--i,1) * 22ms)}` +
  `.spb-join:is(:hover,:focus-visible) .spb-j-s2>span{animation:spb-j-in .5s ease forwards;animation-delay:calc(120ms + var(--i,1) * 28ms)}` +
  `.spb-join .spb-j-ar{width:1.1em;height:1.1em;flex:none}` +
  `.spb-join:is(:hover,:focus-visible) .spb-j-ar{animation:spb-j-arrow .6s ease}` +
  `@keyframes spb-j-dash{to{stroke-dashoffset:-100}}` +
  `@keyframes spb-j-splash{0%{stroke-dasharray:0 100;stroke-dashoffset:0;opacity:1}70%{stroke-dasharray:30 100;stroke-dashoffset:-35;opacity:1}100%{stroke-dasharray:2 100;stroke-dashoffset:-100;opacity:0}}` +
  `@keyframes spb-j-in{0%{transform:translateY(60%);opacity:0;filter:blur(8px)}50%{transform:translateY(-12%);opacity:1;filter:blur(0)}100%{transform:translateY(0);opacity:1}}` +
  `@keyframes spb-j-out{0%{transform:translateY(0);opacity:1}100%{transform:translateY(-70%);opacity:0;filter:blur(3px)}}` +
  `@keyframes spb-j-arrow{0%{transform:translateX(0);opacity:1}49%{transform:translateX(160%);opacity:0}50%{transform:translateX(-160%);opacity:0}100%{transform:translateX(0);opacity:1}}` +
  `@media (prefers-reduced-motion:reduce){.spb-join,.spb-join *{animation:none!important;transition:none!important}.spb-join .spb-j-s2{display:none}.spb-join .spb-j-s1>span{opacity:1!important}}` +
  `.spb-join.spb-v-secondary{--j-bg:#fff;--j-fg:#111;--j-ac:#6b7280;--j-sh:#c9ced6;--j-bd:#d0d5dd}` +
  `.spb-join.spb-v-accent{--j-bg:${A};--j-fg:${ON};--j-ac:#fff;--j-sh:${mix(55, "#000")}}` +
  `.spb-join.spb-v-danger{--j-bg:#e53935;--j-fg:#fff;--j-ac:#ffd0cf;--j-sh:#8e1b18}` +
  `.spb-join.spb-v-minimal{--j-bg:transparent;--j-fg:currentColor;--j-ac:currentColor;--j-sh:transparent;--j-bd:rgba(127,127,127,.5)}` +
  dk(".spb-join.spb-v-secondary", "--j-bg:#171717;--j-fg:#fafafa;--j-ac:#a1a1aa;--j-sh:#000;--j-bd:#2e2e2e") +
  dk(".spb-join.spb-v-primary", "--j-bg:#fafafa;--j-fg:#111;--j-ac:#7c3aed;--j-sh:#a1a1aa");

// ---------- Water Ripple (rings are added by a small script in DesignButton) ----------
const WATER =
  `.spb-water{--w-top:#dcefff;--w-bot:#aed4f3;--w-fg:#0d2a45;--w-sh:11,44,75;position:relative;isolation:isolate;` +
  `padding:calc(var(--spb-py,10px) + 2px) calc(var(--spb-px,18px) + 8px);border-radius:var(--spb-r,999px);color:var(--w-fg);user-select:none;-webkit-user-select:none}` +
  `.spb-water .spb-wt-body{position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;` +
  `background:linear-gradient(160deg,var(--w-top),var(--w-bot));` +
  `box-shadow:0 14px 28px -14px rgba(25,85,150,.5),0 1px 2px rgba(25,70,120,.16),inset 0 0 0 1px rgba(25,85,145,.2),inset 0 1px 0 rgba(255,255,255,.9);` +
  `transition:transform .6s cubic-bezier(.34,1.56,.64,1),filter .24s ease}` +
  `.spb-water:hover .spb-wt-body{filter:brightness(1.05)}` +
  `.spb-water:active .spb-wt-body{transform:scale(1.04,.92);transition-duration:.12s}` +
  `.spb-water .spb-wt-surf{position:absolute;inset:0;overflow:hidden;border-radius:inherit}` +
  `.spb-water .spb-wt-ring{position:absolute;border-radius:50%;pointer-events:none;opacity:0;` +
  `box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.75),inset 0 0 0 3px rgba(var(--w-sh),.25);animation:spb-wt-ring 1.2s cubic-bezier(.2,.7,.3,1) both}` +
  `.spb-water .spb-wt-t{position:relative;display:inline-flex;align-items:center;gap:8px}` +
  `@keyframes spb-wt-ring{from{transform:scale(.04);opacity:var(--p,.7)}to{transform:scale(1);opacity:0}}` +
  `@media (prefers-reduced-motion:reduce){.spb-water .spb-wt-body{transition:none}.spb-water:active .spb-wt-body{transform:none}.spb-water .spb-wt-ring{animation-duration:.01s}}` +
  `.spb-water.spb-v-secondary{--w-top:#d6f5ee;--w-bot:#a9e3d6;--w-fg:#0b3d36;--w-sh:6,60,52}` +
  `.spb-water.spb-v-accent{--w-top:${mix(32, "#fff")};--w-bot:${mix(52, "#fff")};--w-fg:${mix(55, "#000")};--w-sh:30,30,80}` +
  `.spb-water.spb-v-danger{--w-top:#ffe1e1;--w-bot:#f9b4b4;--w-fg:#6b0f0f;--w-sh:107,15,15}` +
  `.spb-water.spb-v-minimal{--w-top:rgba(127,127,127,.12);--w-bot:rgba(127,127,127,.22);--w-fg:currentColor;--w-sh:60,60,60}` +
  dk(".spb-water.spb-v-primary", "--w-top:#1f3d52;--w-bot:#0d202d;--w-fg:#eaf6ff;--w-sh:1,7,13") +
  dk(".spb-water.spb-v-secondary", "--w-top:#14403a;--w-bot:#0a221f;--w-fg:#d9fff6;--w-sh:1,13,11");

// ---------- Wet Paint (drips are pure CSS animation) ----------
const PAINT =
  `.spb-paint{--wp-bg:${A};--wp-bgh:${mix(85, "#000")};--wp-fg:${ON};position:relative;` +
  `padding:var(--spb-py,10px) var(--spb-px,18px);border-radius:var(--spb-r,4px);background:var(--wp-bg);color:var(--wp-fg);transition:background-color .2s ease}` +
  `.spb-paint:hover{--wp-bg:var(--wp-bgh)}` +
  `.spb-paint .spb-pt-t{position:relative;z-index:1}` +
  `.spb-paint .spb-pt-d{position:absolute;top:99%;left:var(--l,10%);transform-origin:top;transform:scaleY(.75);pointer-events:none;animation:spb-pt-d 4s ease-in infinite;animation-delay:var(--dl,0s)}` +
  `.spb-paint .spb-pt-b{display:block;width:8px;height:var(--h,16px);border-radius:0 0 999px 999px;background:var(--wp-bg);transition:background-color .2s ease}` +
  `.spb-paint .spb-pt-r,.spb-paint .spb-pt-l{position:absolute;top:0;width:6px;height:6px}` +
  `.spb-paint .spb-pt-r{left:100%;background:radial-gradient(circle at 100% 100%,transparent 5.4px,var(--wp-bg) 5.6px)}` +
  `.spb-paint .spb-pt-l{right:100%;background:radial-gradient(circle at 0 100%,transparent 5.4px,var(--wp-bg) 5.6px)}` +
  `.spb-paint .spb-pt-drop{position:absolute;top:100%;left:0;width:8px;height:8px;border-radius:50%;background:var(--wp-bg);transform:translateY(-8px);animation:spb-pt-drop 4s ease-in infinite;animation-delay:var(--dl,0s)}` +
  `@keyframes spb-pt-d{0%{transform:scaleY(.75)}12.5%{transform:scaleY(1)}50%{transform:scaleY(.75)}100%{transform:scaleY(.75)}}` +
  `@keyframes spb-pt-drop{0%{transform:translateY(-8px);opacity:1}50%{transform:translateY(50px);opacity:0}100%{transform:translateY(50px);opacity:0}}` +
  `@media (prefers-reduced-motion:reduce){.spb-paint .spb-pt-d,.spb-paint .spb-pt-drop{animation:none}.spb-paint .spb-pt-drop{opacity:0}}` +
  `.spb-paint.spb-v-secondary{--wp-bg:#1f2937;--wp-bgh:#111827;--wp-fg:#fff}` +
  `.spb-paint.spb-v-accent{--wp-bg:#6366f1;--wp-bgh:#4f46e5;--wp-fg:#fff}` +
  `.spb-paint.spb-v-danger{--wp-bg:#e53935;--wp-bgh:#c62828;--wp-fg:#fff}` +
  `.spb-paint.spb-v-minimal{--wp-bg:#52525b;--wp-bgh:#3f3f46;--wp-fg:#fff}`;

// ---------- Cyber (mono slab, scanline frame, dotted halo) ----------
const CYBER =
  `.spb-cyber{--cy-g:${A};position:relative;font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-weight:700;text-transform:uppercase;letter-spacing:.2em;` +
  `padding:calc(var(--spb-py,10px) + 2px) calc(var(--spb-px,18px) + 10px);border-radius:var(--spb-r,0px);background:transparent;` +
  `box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 10%,transparent);transition:box-shadow .3s ease,transform .1s ease}` +
  `.spb-cyber:lang(ur),.spb-cyber:lang(ar){letter-spacing:0}` +
  `.spb-cyber:hover{box-shadow:0 0 30px -6px var(--cy-g),inset 0 0 0 1px color-mix(in srgb,currentColor 10%,transparent)}` +
  `.spb-cyber:active{transform:translateY(1px)}` +
  `.spb-cyber .spb-cy-e{position:absolute;pointer-events:none;opacity:.5;box-shadow:0 0 14px 0 var(--cy-g);transition:opacity .3s ease}` +
  `.spb-cyber .spb-cy-el,.spb-cyber .spb-cy-er{top:-22px;bottom:-22px;width:1px;background:linear-gradient(to bottom,transparent,var(--cy-g),transparent)}` +
  `.spb-cyber .spb-cy-el{left:0}.spb-cyber .spb-cy-er{right:0}` +
  `.spb-cyber .spb-cy-et,.spb-cyber .spb-cy-eb{left:-22px;right:-22px;height:1px;background:linear-gradient(to right,transparent,var(--cy-g),transparent)}` +
  `.spb-cyber .spb-cy-et{top:0}.spb-cyber .spb-cy-eb{bottom:0}` +
  `.spb-cyber:is(:hover,:focus-visible) .spb-cy-e{opacity:1}` +
  `.spb-cyber .spb-cy-halo{position:absolute;inset:-64px;pointer-events:none;opacity:0;transition:opacity .5s ease;` +
  `background-image:radial-gradient(color-mix(in srgb,var(--cy-g) 30%,transparent) 1px,transparent 1px);background-size:3px 3px;` +
  `-webkit-mask-image:radial-gradient(ellipse at center,#000 20%,transparent 50%);mask-image:radial-gradient(ellipse at center,#000 20%,transparent 50%)}` +
  `.spb-cyber:is(:hover,:focus-visible) .spb-cy-halo{opacity:1}` +
  `.spb-cyber .spb-cy-tx{position:absolute;inset:0;pointer-events:none;opacity:.1;` +
  `background-image:radial-gradient(color-mix(in srgb,currentColor 80%,transparent) 1px,transparent 1px);background-size:4px 4px;` +
  `-webkit-mask-image:radial-gradient(ellipse at center,transparent 35%,#000 100%);mask-image:radial-gradient(ellipse at center,transparent 35%,#000 100%)}` +
  `.spb-cyber .spb-cy-t{position:relative;z-index:1;display:inline-flex;align-items:center;gap:8px}` +
  `.spb-cyber.spb-v-secondary{--cy-g:color-mix(in srgb,currentColor 70%,transparent)}` +
  `.spb-cyber.spb-v-accent{--cy-g:#22d3ee}` +
  `.spb-cyber.spb-v-danger{--cy-g:#ef4444;color:#ef4444}` +
  `.spb-cyber.spb-v-minimal{--cy-g:color-mix(in srgb,currentColor 45%,transparent)}`;

// ---------- Iso (standing slab that sinks when pressed) ----------
const ISO =
  `.spb-iso{--d:4px;--i-bd:#171717;--i-face:#fff;--i-fg:#171717;--i-side:#e4e4e7;--i-hov:#f4f4f5;position:relative;margin:0 var(--d) var(--d) 0;border-radius:var(--spb-r,3px)}` +
  `.spb-iso .spb-iso-side{position:absolute;inset:0;transform:translate(var(--d),var(--d));border:1px solid var(--i-bd);border-radius:inherit;background:var(--i-side);pointer-events:none}` +
  `.spb-iso .spb-iso-face{position:relative;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;` +
  `padding:var(--spb-py,10px) var(--spb-px,18px);border:1px solid var(--i-bd);border-radius:inherit;background:var(--i-face);color:var(--i-fg);` +
  `transition:transform .08s ease,background-color .15s ease}` +
  `.spb-iso:hover .spb-iso-face{background:var(--i-hov)}` +
  `.spb-iso:active .spb-iso-face{transform:translate(var(--d),var(--d))}` +
  `@media (prefers-reduced-motion:reduce){.spb-iso .spb-iso-face{transition:none}}` +
  `.spb-iso.spb-v-primary{--i-bd:${A};--i-face:${A};--i-fg:${ON};--i-side:${mix(75, "#000")};--i-hov:${mix(90, "#000")}}` +
  `.spb-iso.spb-v-accent{--i-bd:${A};--i-face:${mix(14, "#fff")};--i-fg:${A};--i-side:${mix(35, "#fff")};--i-hov:${mix(24, "#fff")}}` +
  `.spb-iso.spb-v-danger{--i-bd:#c62828;--i-face:#fff;--i-fg:#c62828;--i-side:#fecaca;--i-hov:#fef2f2}` +
  `.spb-iso.spb-v-minimal{--i-bd:#a1a1aa;--i-face:#fff;--i-fg:#52525b;--i-side:#f4f4f5;--i-hov:#fafafa}` +
  dk(".spb-iso.spb-v-secondary", "--i-bd:#fafafa;--i-face:#171717;--i-fg:#fafafa;--i-side:#3f3f46;--i-hov:#262626") +
  dk(".spb-iso.spb-v-accent", `--i-face:${mix(18, "#000")};--i-fg:${mix(70, "#fff")};--i-side:${mix(30, "#000")};--i-hov:${mix(26, "#000")}`) +
  dk(".spb-iso.spb-v-danger", "--i-face:#171717;--i-fg:#f87171;--i-side:#450a0a;--i-hov:#262626") +
  dk(".spb-iso.spb-v-minimal", "--i-bd:#52525b;--i-face:#0a0a0a;--i-fg:#d4d4d8;--i-side:#18181b;--i-hov:#171717");

// ---------- Gradient Glow (pure CSS: registered properties make the gradient animate) ----------
const GD_REG = [
  ["px", "<percentage>", "11.14%", false],
  ["py", "<percentage>", "140%", false],
  ["sx", "<percentage>", "150%", false],
  ["sy", "<percentage>", "180.06%", false],
  ["c1", "<color>", "#000", false],
  ["c2", "<color>", "#08012c", false],
  ["c3", "<color>", "#4e1e40", false],
  ["c4", "<color>", "#70464e", false],
  ["c5", "<color>", "#88394c", false],
  ["ba", "<angle>", "20deg", true],
  ["b1", "<color>", "hsla(340,75%,60%,.2)", true],
  ["b2", "<color>", "hsla(340,75%,40%,.75)", true],
  ["t1", "<percentage>", "37.35%", false],
  ["t2", "<percentage>", "61.36%", false],
  ["t3", "<percentage>", "78.42%", false],
  ["t4", "<percentage>", "89.52%", false],
  ["t5", "<percentage>", "100%", false],
] as [string, string, string, boolean][];
const GD_PROPS = GD_REG.map(([n, s, v, inh]) => `@property --gd-${n}{syntax:"${s}";initial-value:${v};inherits:${inh}}`).join("");
const GD_TRANS = GD_REG.map(([n]) => `--gd-${n} .5s`).join(",");
const GRADIENT =
  GD_PROPS +
  `.spb-gradient{--k1:#000;--k2:#08012c;--k3:#4e1e40;--k4:#70464e;--k5:#88394c;--kb:20deg;--kb1:hsla(340,75%,60%,.2);--kb2:hsla(340,75%,40%,.75);` +
  `--h1:#c96287;--h2:#c66c64;--h3:#cc7d23;--h4:#37140a;--h5:#000;--hpx:0%;--hpy:91.51%;--hsx:120.24%;--hsy:103.18%;` +
  `--ht1:0%;--ht2:8.8%;--ht3:21.44%;--ht4:71.34%;--ht5:85.76%;--hb:190deg;--hb1:hsla(340,78%,90%,.1);--hb2:hsla(340,75%,90%,.6);` +
  `--gd-px:11.14%;--gd-py:140%;--gd-sx:150%;--gd-sy:180.06%;--gd-c1:var(--k1);--gd-c2:var(--k2);--gd-c3:var(--k3);--gd-c4:var(--k4);--gd-c5:var(--k5);` +
  `--gd-ba:var(--kb);--gd-b1:var(--kb1);--gd-b2:var(--kb2);--gd-t1:37.35%;--gd-t2:61.36%;--gd-t3:78.42%;--gd-t4:89.52%;--gd-t5:100%;` +
  `position:relative;min-width:132px;padding:calc(var(--spb-py,10px) + 4px) calc(var(--spb-px,18px) + 16px);border-radius:var(--spb-r,11px);color:#fff;` +
  `text-shadow:0 1px 2px rgba(0,0,0,.45);` +
  `background:radial-gradient(var(--gd-sx) var(--gd-sy) at var(--gd-px) var(--gd-py),var(--gd-c1) var(--gd-t1),var(--gd-c2) var(--gd-t2),var(--gd-c3) var(--gd-t3),var(--gd-c4) var(--gd-t4),var(--gd-c5) var(--gd-t5));` +
  `transition:${GD_TRANS}}` +
  `.spb-gradient::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;` +
  `background:linear-gradient(var(--gd-ba),var(--gd-b1),var(--gd-b2));` +
  `-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude}` +
  `.spb-gradient:is(:hover,:focus-visible){--gd-px:var(--hpx);--gd-py:var(--hpy);--gd-sx:var(--hsx);--gd-sy:var(--hsy);` +
  `--gd-c1:var(--h1);--gd-c2:var(--h2);--gd-c3:var(--h3);--gd-c4:var(--h4);--gd-c5:var(--h5);--gd-ba:var(--hb);--gd-b1:var(--hb1);--gd-b2:var(--hb2);` +
  `--gd-t1:var(--ht1);--gd-t2:var(--ht2);--gd-t3:var(--ht3);--gd-t4:var(--ht4);--gd-t5:var(--ht5)}` +
  `@media (prefers-reduced-motion:reduce){.spb-gradient{transition:none}}` +
  `.spb-gradient.spb-v-secondary{--k1:#000022;--k2:#1f3f6d;--k3:#469396;--k4:#f1ffa5;--kb:200deg;--kb1:hsla(320,75%,90%,.6);--kb2:hsla(320,50%,90%,.15);` +
  `--h1:#000020;--h2:#f1ffa5;--h3:#469396;--h4:#1f3f6d;--h5:#000;--hpx:0%;--hpy:95.51%;--hsx:110.24%;--hsy:110.2%;` +
  `--ht1:0%;--ht2:10%;--ht3:35.44%;--ht4:71.34%;--ht5:90.76%;--hb:210deg;--hb1:hsla(320,75%,90%,.2);--hb2:hsla(320,50%,90%,.75)}` +
  `.spb-gradient.spb-v-accent{--k1:#000;--k2:${mix(25, "#000")};--k3:${mix(55, "#000")};--k4:${mix(80, "#000")};--k5:${A};` +
  `--h1:${mix(70, "#fff")};--h2:${A};--h3:${mix(60, "#000")};--h4:${mix(25, "#000")};--h5:#000}` +
  `.spb-gradient.spb-v-danger{--k1:#000;--k2:#2c0606;--k3:#5a1010;--k4:#8a1c1c;--k5:#b32626;--kb1:hsla(0,75%,60%,.25);--kb2:hsla(0,75%,40%,.75);` +
  `--h1:#ff8a65;--h2:#e53935;--h3:#8a1c1c;--h4:#2c0606;--h5:#000;--hb1:hsla(0,78%,90%,.1);--hb2:hsla(0,75%,90%,.6)}` +
  `.spb-gradient.spb-v-minimal{--k1:#111;--k2:#1c1c1f;--k3:#2a2a30;--k4:#3a3a42;--k5:#4a4a54;--kb1:hsla(0,0%,90%,.2);--kb2:hsla(0,0%,60%,.6);` +
  `--h1:#8a8a96;--h2:#5a5a66;--h3:#3a3a42;--h4:#1c1c1f;--h5:#000;--hb1:hsla(0,0%,90%,.1);--hb2:hsla(0,0%,90%,.6)}`;

// ---------- Coupon Reveal (peel with clip-path; the click logic is a small script in DesignButton) ----------
const COUPON =
  `.spb-coupon{--cp-c:${A};--cp-on:${ON};--cp-t:var(--cp-c);--px:calc(100% - 24px);position:relative;min-width:240px;` +
  `padding:calc(var(--spb-py,10px) + 4px) calc(var(--spb-px,18px) + 6px);border-radius:var(--spb-r,8px);overflow:visible;user-select:none;-webkit-user-select:none;` +
  `transition:transform .2s ease}` +
  `.spb-coupon:hover{--px:calc(100% - 48px)}` +
  `.spb-coupon.is-peeled{--px:-48px}` +
  `.spb-coupon:active{transform:scale(.98)}` +
  `.spb-coupon .spb-cp-size{visibility:hidden;pointer-events:none}` +
  `.spb-coupon .spb-cp-under{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;box-sizing:border-box;border-radius:inherit;` +
  `border:2px dashed var(--cp-c);background:color-mix(in srgb,var(--cp-c) 12%,transparent);color:var(--cp-t);font-weight:600;transition:background-color .3s ease,border-color .3s ease,color .3s ease}` +
  `.spb-coupon .spb-cp-back,.spb-coupon .spb-cp-code{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:6px;transition:opacity .2s ease}` +
  `.spb-coupon .spb-cp-code{opacity:0}` +
  `.spb-coupon:hover .spb-cp-code,.spb-coupon.is-peeled .spb-cp-code{opacity:1}` +
  `.spb-coupon:hover .spb-cp-back,.spb-coupon.is-peeled .spb-cp-back{opacity:0}` +
  `.spb-coupon .spb-cp-chip{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:.85em;letter-spacing:.08em;padding:2px 8px;border-radius:4px;background:color-mix(in srgb,var(--cp-c) 12%,transparent)}` +
  `.spb-coupon .spb-cp-ic{width:1em;height:1em;opacity:.7;flex:none}` +
  `.spb-coupon .spb-cp-ok{display:none}` +
  `.spb-coupon.is-copied{--cp-c:#2dd4bf;--cp-t:#2dd4bf}` +
  `.spb-coupon.is-copied .spb-cp-ok{display:inline-flex;align-items:center;gap:6px}` +
  `.spb-coupon.is-copied .spb-cp-chip,.spb-coupon.is-copied .spb-cp-copy{display:none}` +
  `.spb-coupon .spb-cp-cover{position:absolute;inset:0;z-index:1;display:flex;align-items:center;justify-content:center;border-radius:inherit;pointer-events:none;` +
  `background:var(--cp-c);color:var(--cp-on);font-weight:600;box-shadow:0 2px 6px rgba(0,0,0,.2);` +
  `clip-path:polygon(0 0,var(--px) 0,calc(var(--px) - 24px) 100%,0 100%);transition:clip-path .4s cubic-bezier(.22,1,.36,1)}` +
  `.spb-coupon .spb-cp-cover span{padding:0 24px;overflow:hidden;text-overflow:ellipsis}` +
  `.spb-coupon .spb-cp-flap{position:absolute;top:-4px;left:calc(var(--px) - 36px);z-index:2;width:48px;height:56px;color:var(--cp-c);pointer-events:none;` +
  `transform-origin:bottom left;filter:drop-shadow(-3px 4px 5px rgba(0,0,0,.18));` +
  `transition:left .4s cubic-bezier(.22,1,.36,1),transform .4s cubic-bezier(.22,1,.36,1),opacity .25s ease-out}` +
  `.spb-coupon:hover .spb-cp-flap{transform:scale(1.05)}` +
  `.spb-coupon.is-peeled .spb-cp-flap{opacity:0;transform:scale(.8)}` +
  `@media (prefers-reduced-motion:reduce){.spb-coupon,.spb-coupon .spb-cp-cover,.spb-coupon .spb-cp-flap{transition:none}}` +
  `.spb-coupon.spb-v-secondary{--cp-c:#111827;--cp-on:#fff}` +
  `.spb-coupon.spb-v-accent{--cp-c:#6366f1;--cp-on:#fff}` +
  `.spb-coupon.spb-v-danger{--cp-c:#e53935;--cp-on:#fff}` +
  `.spb-coupon.spb-v-minimal{--cp-c:#52525b;--cp-on:#fff}` +
  dk(".spb-coupon.spb-v-primary", `--cp-t:${mix(70, "#fff")}`) +
  dk(".spb-coupon.spb-v-secondary", "--cp-c:#e5e7eb;--cp-on:#111827") +
  dk(".spb-coupon.spb-v-minimal", "--cp-c:#a1a1aa;--cp-on:#111827") +
  dk(".spb-coupon.spb-v-primary.is-copied", "--cp-t:#2dd4bf") +
  dk(".spb-coupon.spb-v-secondary.is-copied", "--cp-c:#2dd4bf;--cp-t:#2dd4bf;--cp-on:#111827");

// ---------- Shimmer (3D key; sparks follow the mouse via --sx set by a small script) ----------
const SHIMMER =
  `.spb-shimmer{--sh-top:#9ca3af;--sh-bot:#1f2937;--sh-ht:#fff;--sh-hm:#9ca3af;--sh-hb:#d1d5db;--sh-fg:#fff;--sh-hfg:#111827;--sh-edge:#374151;--sh-line:#9ca3af;--sh-sp:#1f2937;` +
  `position:relative;overflow:hidden;user-select:none;-webkit-user-select:none;font-weight:700;` +
  `padding:calc(var(--spb-py,10px) + 2px) calc(var(--spb-px,18px) + 4px);border-radius:var(--spb-r,4px);` +
  `background:linear-gradient(to bottom,var(--sh-top),var(--sh-bot));color:var(--sh-fg);` +
  `text-shadow:0 -2px 1px rgba(0,0,0,.3),0 2px 1px rgba(255,255,255,.3);` +
  `box-shadow:inset 0 0 .1rem 0 var(--sh-line),0 .3rem .1rem -.2rem rgba(0,0,0,.35),0 .3rem 0 0 var(--sh-edge),0 .4rem 0 .1rem rgba(0,0,0,.25),-.4rem .4rem .2rem 0 rgba(0,0,0,.3);` +
  `transition:transform .2s ease-out,box-shadow .2s ease-out,color .2s ease-out}` +
  `.spb-shimmer:hover{transform:translateY(6px);background:linear-gradient(to bottom,var(--sh-ht),var(--sh-hm),var(--sh-hb));color:var(--sh-hfg);` +
  `text-shadow:0 0 5px rgba(255,255,255,.8);` +
  `box-shadow:inset 0 0 .1rem 0 var(--sh-line),0 0 .1rem -.2rem rgba(0,0,0,.35),0 0 0 0 var(--sh-edge),0 .1rem 0 .1rem rgba(0,0,0,.25),-.1rem 0 .2rem 0 rgba(0,0,0,.3)}` +
  `.spb-shimmer .spb-sh-t{position:relative;z-index:10}` +
  `.spb-shimmer .spb-sh-sweep{position:absolute;top:0;bottom:0;left:0;width:32px;pointer-events:none;` +
  `background:linear-gradient(to right,transparent,rgba(255,255,255,.4),transparent);transform:translateX(32px) skewX(-32deg);transition:all .2s ease-out}` +
  `.spb-shimmer:hover .spb-sh-sweep{width:16px;transform:translateX(-48px);opacity:0}` +
  `.spb-shimmer .spb-sh-fx{position:absolute;left:50%;top:12%;z-index:20;pointer-events:none;opacity:0;transform:translateX(var(--sx,0%));transition:opacity .2s ease-out,transform .2s ease-out}` +
  `.spb-shimmer:hover .spb-sh-fx{opacity:1}` +
  `.spb-shimmer .spb-sh-p{position:absolute;left:50%;top:50%;width:48px;height:48px;translate:-50% -50%;animation:spb-sh-spin 8s linear infinite;animation-delay:calc(var(--i,0) * -2.667s)}` +
  `.spb-shimmer .spb-sh-dot{position:absolute;left:50%;top:50%;width:12px;height:12px;translate:-50% -50%;border-radius:50%;background:var(--sh-sp);filter:blur(4px);animation:spb-sh-spin 4s linear reverse infinite}` +
  `.spb-shimmer .spb-sh-ring{position:absolute;inset:0;border-radius:50%;background:radial-gradient(var(--sh-sp) 69%,transparent 70%);background-size:45%;background-position:2%;animation:spb-sh-flick 8s linear infinite}` +
  `@keyframes spb-sh-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}` +
  `@keyframes spb-sh-flick{0%{background-size:45%;background-position:2%}50%{background-size:42%;background-position:0%}100%{background-size:45%;background-position:2%}}` +
  `@media (prefers-reduced-motion:reduce){.spb-shimmer,.spb-shimmer .spb-sh-sweep,.spb-shimmer .spb-sh-fx{transition:none}.spb-shimmer:hover{transform:none}.spb-shimmer .spb-sh-p,.spb-shimmer .spb-sh-dot,.spb-shimmer .spb-sh-ring{animation:none}}` +
  `.spb-shimmer.spb-v-secondary{--sh-top:#f3f4f6;--sh-bot:#d1d5db;--sh-ht:#111827;--sh-hm:#374151;--sh-hb:#4b5563;--sh-fg:#111827;--sh-hfg:#fff;--sh-edge:#9ca3af;--sh-line:#fff;--sh-sp:#f3f4f6;text-shadow:0 1px 0 rgba(255,255,255,.6)}` +
  `.spb-shimmer.spb-v-accent{--sh-top:${mix(70, "#fff")};--sh-bot:${mix(60, "#000")};--sh-ht:#fff;--sh-hm:${A};--sh-hb:${mix(70, "#fff")};--sh-fg:${ON};--sh-hfg:#111827;--sh-edge:${mix(45, "#000")};--sh-line:${mix(60, "#fff")};--sh-sp:${mix(40, "#000")}}` +
  `.spb-shimmer.spb-v-danger{--sh-top:#f87171;--sh-bot:#7f1d1d;--sh-ht:#fff;--sh-hm:#f87171;--sh-hb:#fecaca;--sh-fg:#fff;--sh-hfg:#450a0a;--sh-edge:#5a1010;--sh-line:#fca5a5;--sh-sp:#7f1d1d}` +
  `.spb-shimmer.spb-v-minimal{--sh-top:rgba(127,127,127,.35);--sh-bot:rgba(127,127,127,.12);--sh-ht:rgba(127,127,127,.55);--sh-hm:rgba(127,127,127,.4);--sh-hb:rgba(127,127,127,.3);--sh-fg:currentColor;--sh-hfg:currentColor;--sh-edge:rgba(127,127,127,.35);--sh-line:rgba(127,127,127,.5);--sh-sp:currentColor;text-shadow:none}` +
  dk(".spb-shimmer.spb-v-secondary", "--sh-top:#4b5563;--sh-bot:#1f2937;--sh-ht:#f9fafb;--sh-hm:#d1d5db;--sh-hb:#9ca3af;--sh-fg:#f9fafb;--sh-hfg:#111827;--sh-edge:#111827;--sh-line:#6b7280;--sh-sp:#111827");

// ---------- Rainbow Border (pure CSS; blur lowered from 50px to 24px so many buttons stay smooth) ----------
const RAINBOW =
  `.spb-rainbow{--rb-bg:#000;--rb-fg:#fff;position:relative;isolation:isolate;padding:0;border-radius:var(--spb-r,12px);color:var(--rb-fg);` +
  `transition:transform .2s ease}` +
  `.spb-rainbow:active{transform:translateY(1px)}` +
  `.spb-rainbow .spb-rb-in{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:var(--spb-py,10px) calc(var(--spb-px,18px) + 4px);border-radius:inherit;background:var(--rb-bg)}` +
  `.spb-rainbow::before,.spb-rainbow::after{content:"";position:absolute;left:-2px;top:-2px;width:calc(100% + 4px);height:calc(100% + 4px);z-index:-1;pointer-events:none;` +
  `border-radius:calc(var(--spb-r,12px) + 2px);` +
  `background:linear-gradient(45deg,#fb0094,#0000ff,#00ff00,#ffff00,#ff0000,#fb0094,#0000ff,#00ff00,#ffff00,#ff0000);background-size:400%;animation:spb-rb 20s linear infinite}` +
  `.spb-rainbow::after{filter:blur(24px);opacity:.8}` +
  `@keyframes spb-rb{0%{background-position:0 0}50%{background-position:400% 0}100%{background-position:0 0}}` +
  `@media (prefers-reduced-motion:reduce){.spb-rainbow::before,.spb-rainbow::after{animation:none}}` +
  `.spb-rainbow.spb-v-secondary{--rb-bg:#fff;--rb-fg:#111}` +
  `.spb-rainbow.spb-v-accent{--rb-bg:${A};--rb-fg:${ON}}` +
  `.spb-rainbow.spb-v-danger{--rb-bg:#450a0a;--rb-fg:#fff}` +
  `.spb-rainbow.spb-v-minimal{--rb-bg:#18181b;--rb-fg:#fafafa}` +
  dk(".spb-rainbow.spb-v-secondary", "--rb-bg:#171717;--rb-fg:#fafafa");

// ---------- Border Trace (a light runs around the border; pure CSS) ----------
// The ring is the ::before layer, cut out with a mask so only the 2px edge shows.
// --bt-a is an animated angle (needs @property; old browsers just show a still ring).
const TRACE =
  `@property --bt-a{syntax:"<angle>";initial-value:0deg;inherits:false}` +
  `.spb-trace{--bt-bg:#0a0a0a;--bt-fg:#fff;--bt-c:#fff;--bt-line:rgba(255,255,255,.14);` +
  `position:relative;isolation:isolate;border-radius:var(--spb-r,999px);` +
  `padding:var(--spb-py,10px) calc(var(--spb-px,18px) + 6px);background:var(--bt-bg);color:var(--bt-fg);` +
  `box-shadow:inset 0 0 0 1px var(--bt-line);transition:transform .15s ease,box-shadow .3s ease}` +
  `.spb-trace:active{transform:translateY(1px)}` +
  `.spb-trace .spb-tr-t{position:relative;z-index:1}` +
  `.spb-trace::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:2px;pointer-events:none;` +
  `background:conic-gradient(from var(--bt-a),transparent 0,transparent 62%,var(--bt-c) 100%);` +
  `-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;` +
  `mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask-composite:exclude;` +
  `animation:spb-bt 3.6s linear infinite}` +
  `.spb-trace:hover::before,.spb-trace:focus-visible::before{animation-duration:1.7s}` +
  `.spb-trace:hover{box-shadow:inset 0 0 0 1px var(--bt-line),0 0 22px -6px var(--bt-c)}` +
  `@keyframes spb-bt{to{--bt-a:360deg}}` +
  `@media (prefers-reduced-motion:reduce){.spb-trace::before{animation:none}}` +
  `.spb-trace.spb-v-secondary{--bt-bg:#fff;--bt-fg:#111;--bt-c:#111;--bt-line:rgba(0,0,0,.16)}` +
  `.spb-trace.spb-v-accent{--bt-bg:${A};--bt-fg:${ON};--bt-c:${ON};--bt-line:rgba(255,255,255,.2)}` +
  `.spb-trace.spb-v-danger{--bt-bg:#450a0a;--bt-fg:#fff;--bt-c:#ff6b6b;--bt-line:rgba(255,255,255,.14)}` +
  `.spb-trace.spb-v-minimal{--bt-bg:transparent;--bt-fg:currentColor;--bt-c:currentColor;--bt-line:rgba(127,127,127,.35)}` +
  dk(".spb-trace.spb-v-secondary", "--bt-bg:#171717;--bt-fg:#fafafa;--bt-c:#fafafa;--bt-line:rgba(255,255,255,.18)");

// ---------- Chrome (liquid silver inside a dark pill; pure CSS, no WebGL) ----------
const CHROME =
  `.spb-chrome{--ch-bg:#0a0a0a;--ch-fg:#fff;--ch-edge:#262626;position:relative;isolation:isolate;overflow:hidden;` +
  `border:2px solid var(--ch-edge);border-radius:var(--spb-r,999px);` +
  `padding:calc(var(--spb-py,10px) + 4px) calc(var(--spb-px,18px) + 6px);background:var(--ch-bg);color:var(--ch-fg);` +
  `box-shadow:0 8px 20px -8px rgba(0,0,0,.55);transition:transform .075s ease}` +
  `.spb-chrome:active{transform:scale(.95)}` +
  `.spb-chrome::before{content:"";position:absolute;inset:-70%;z-index:-1;pointer-events:none;opacity:.8;filter:blur(6px);` +
  `background:radial-gradient(38% 52% at 30% 40%,rgba(255,255,255,.6),transparent 70%),radial-gradient(34% 48% at 72% 62%,rgba(190,200,215,.55),transparent 70%),` +
  `conic-gradient(from 0deg at 50% 50%,#0a0a0a,#5b6068,#0a0a0a,#a2a8b2,#0a0a0a,#4a4f57,#0a0a0a);` +
  `animation:spb-ch 9s linear infinite;transition:opacity .5s ease}` +
  `.spb-chrome:hover::before,.spb-chrome:focus-visible::before{opacity:1;animation-duration:4.5s}` +
  `.spb-chrome .spb-ch-t{position:relative;z-index:1;mix-blend-mode:difference}` +
  `@keyframes spb-ch{to{transform:rotate(360deg)}}` +
  `@media (prefers-reduced-motion:reduce){.spb-chrome::before{animation:none}}` +
  `.spb-chrome.spb-v-secondary{--ch-bg:#d6d9df;--ch-fg:#111;--ch-edge:#b6bbc4}` +
  `.spb-chrome.spb-v-secondary::before{filter:blur(6px) invert(1)}` +
  `.spb-chrome.spb-v-accent{--ch-bg:${A};--ch-fg:${ON};--ch-edge:${mix(70, "#000")}}` +
  `.spb-chrome.spb-v-accent::before{opacity:.5}.spb-chrome.spb-v-accent:hover::before{opacity:.7}` +
  `.spb-chrome.spb-v-accent .spb-ch-t,.spb-chrome.spb-v-danger .spb-ch-t,.spb-chrome.spb-v-minimal .spb-ch-t{mix-blend-mode:normal}` +
  `.spb-chrome.spb-v-danger{--ch-bg:#7f1d1d;--ch-fg:#fff;--ch-edge:#450a0a}` +
  `.spb-chrome.spb-v-danger::before{opacity:.5}.spb-chrome.spb-v-danger:hover::before{opacity:.7}` +
  `.spb-chrome.spb-v-minimal{--ch-bg:transparent;--ch-fg:currentColor;--ch-edge:rgba(127,127,127,.4);box-shadow:none}` +
  `.spb-chrome.spb-v-minimal::before{opacity:.25}.spb-chrome.spb-v-minimal:hover::before{opacity:.5}` +
  dk(".spb-chrome.spb-v-secondary", "--ch-bg:#171717;--ch-fg:#fafafa;--ch-edge:#303030") +
  dk(".spb-chrome.spb-v-secondary::before", "filter:blur(6px)");

// ---------- Gulp (the bin eats the label; animation steps are driven by GulpButton.tsx) ----------
const GULP =
  `@property --gp-p{syntax:'<number>';inherits:true;initial-value:0}` +
  `.spb-gulp{--gp-accent:#a81330;--gp-ring-c:var(--gp-accent);--gp-focus-c:color-mix(in srgb,var(--gp-accent),#000 40%);--fg:#fff;` +
  `--h:calc(var(--spb-fs,14px) * 3.2);--u:calc(var(--h) * .58);--pad-l:calc(var(--h) * .26);--pad-r:calc(var(--h) * .4);--gap:calc(var(--h) * .1);` +
  `--rr:calc(var(--h) / 2);--w:calc(var(--h) * 2.9);--cx:calc((var(--w) - var(--h)) / 2);--ix:calc(var(--w) / 2 - var(--pad-l) - var(--u) / 2);--fx:0px;--sx:0px;` +
  `--face:var(--gp-accent);--face-2:color-mix(in srgb,var(--gp-accent),#fff 16%);--face-3:color-mix(in srgb,var(--gp-accent),#000 42%);--face-lit:color-mix(in srgb,var(--gp-accent),#fff 7%);` +
  `--shadow:color-mix(in srgb,var(--face-3) 38%,transparent);--glow:color-mix(in srgb,var(--face-2) 44%,transparent);` +
  `--ambient:0 16px 34px -12px var(--shadow),0 3px 9px -4px var(--shadow);` +
  `--light:linear-gradient(180deg,rgba(255,255,255,.44) 0 1.5px,rgba(255,255,255,0) 1.5px),linear-gradient(180deg,rgba(0,0,0,0) calc(100% - 1.5px),rgba(0,0,0,.2) calc(100% - 1.5px)),` +
  `radial-gradient(118% 86% at 18% -14%,rgba(255,255,255,.2),rgba(255,255,255,0) 58%),radial-gradient(88% 62% at 50% 116%,rgba(255,255,255,.1),rgba(255,255,255,0) 62%);` +
  `--e-out:cubic-bezier(.22,1,.36,1);--t-p:.26s;` +
  `position:relative;display:inline-block;padding:0;border:0;background:none;font-size:var(--spb-fs,14px);` +
  `transition:--gp-p var(--t-p) var(--e-out),opacity .25s linear}` +
  `.spb-gulp[data-state="done"]{--t-p:.38s}` +
  `.spb-gulp[data-disabled="true"]{opacity:.55}` +
  `.spb-gulp.spb-v-secondary{--gp-accent:#334155}` +
  `.spb-gulp.spb-v-accent{--gp-accent:${A};--fg:${ON}}` +
  `.spb-gulp.spb-v-danger{--gp-accent:#d32f2f}` +
  `.spb-gulp.spb-v-minimal{--gp-accent:#52525b}` +
  dk(".spb-gulp", "--gp-ring-c:color-mix(in srgb,var(--gp-accent),#fff 30%);--gp-focus-c:color-mix(in srgb,var(--gp-accent),#fff 45%)") +
  `.spb-gp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}` +
  `.spb-gp-body{position:relative;display:inline-block;transition:scale .16s var(--e-out)}` +
  `.spb-gulp[data-state="idle"]:not([data-disabled="true"]):has(.spb-gp-btn:active) .spb-gp-body{scale:.97}` +
  `.spb-gulp:has(.spb-gp-btn:focus-visible) .spb-gp-body{outline:3px solid var(--gp-focus-c);outline-offset:5px;border-radius:var(--rr)}` +
  `.spb-gp-face{position:absolute;inset:0;z-index:2;background:var(--light),linear-gradient(135deg,var(--face-2) 0%,var(--face) 52%,var(--face-3) 100%);` +
  `clip-path:inset(0 var(--fx) round var(--rr));transition:clip-path .44s var(--e-out)}` +
  `.spb-gp-face::after{content:"";position:absolute;inset:0;opacity:0;transition:opacity .2s linear;` +
  `background:var(--light),linear-gradient(135deg,var(--face-2) 0%,var(--face-lit) 52%,var(--face-3) 100%)}` +
  `.spb-gulp[data-state="idle"]:not([data-disabled="true"]):hover .spb-gp-face::after{opacity:1}` +
  `.spb-gp-shade{position:absolute;z-index:1;pointer-events:none;box-shadow:var(--ambient);transition:opacity .44s linear}` +
  `.spb-gp-shade--pill{inset:0;border-radius:var(--rr)}` +
  `.spb-gp-shade--pill::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:0 22px 48px -14px var(--glow);opacity:0;transition:opacity .22s linear}` +
  `.spb-gulp[data-state="idle"]:not([data-disabled="true"]):hover .spb-gp-shade--pill::after{opacity:1}` +
  `.spb-gp-shade--disc{left:50%;top:50%;width:var(--h);height:var(--h);translate:-50% -50%;border-radius:50%;opacity:0}` +
  `.spb-gp-btn{position:relative;z-index:3;display:flex;align-items:center;gap:var(--gap);height:var(--h);padding:0 var(--pad-r) 0 var(--pad-l);` +
  `margin:0;border:0;background:transparent;color:var(--fg);font-family:var(--spb-font,inherit);font-weight:var(--spb-weight,700);` +
  `font-size:calc(var(--h) * .34);letter-spacing:var(--spb-ls,.01em);text-transform:var(--spb-tt,none);line-height:1;white-space:nowrap;` +
  `cursor:pointer;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;` +
  `clip-path:inset(0 var(--fx) round var(--rr));transition:clip-path .44s var(--e-out)}` +
  `.spb-gp-btn:focus{outline:none}` +
  `.spb-gulp[data-disabled="true"] .spb-gp-btn,.spb-gulp:not([data-state="idle"]) .spb-gp-btn{cursor:default}` +
  `.spb-gp-seat{position:relative;flex:none;width:var(--u);height:var(--u);translate:var(--sx) 0;transition:translate .44s var(--e-out)}` +
  `.spb-gp-icon{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:var(--fg);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;overflow:visible}` +
  `.spb-gp-can{transform-box:view-box;transform-origin:24px 41px;transition:rotate .42s var(--e-out)}` +
  `.spb-gp-lid{transform-box:view-box;transform-origin:11.5px 13px;transition:rotate .42s var(--e-out)}` +
  `.spb-gulp[data-state="eat"] .spb-gp-can{rotate:14deg}` +
  `.spb-gulp[data-state="eat"] .spb-gp-lid{rotate:-54deg}` +
  `.spb-gp-fill{fill:var(--fg);stroke:none;translate:0 calc(46px - var(--gp-p) * 29px)}` +
  `.spb-gp-label{display:inline-block}.spb-gp-ch{display:inline-block}` +
  `.spb-gp-g{display:inline-block;transition:translate .34s var(--e-out),opacity .2s linear}` +
  `.spb-gulp[data-state="eat"] .spb-gp-g{translate:0 -7%;transition-delay:calc(var(--i) * 30ms)}` +
  `.spb-gulp[data-state="eat"] .spb-gp-ch{will-change:transform;animation:spb-gp-fly .48s calc(.38s + var(--i) * .1s) both}` +
  `@keyframes spb-gp-fly{0%{translate:0 0;scale:1;animation-timing-function:cubic-bezier(.3,.7,.45,1)}` +
  `46%{translate:calc(var(--dx) * .76px) calc(var(--dy) * 1px - var(--u) * .62);scale:.78;animation-timing-function:cubic-bezier(.5,0,.8,.45)}` +
  `80%{translate:calc(var(--dx) * 1px) calc(var(--dy) * 1px);scale:.5;animation-timing-function:ease-out}` +
  `100%{translate:calc(var(--dx) * 1px - var(--u) * .04) calc(var(--dy) * 1px + var(--u) * .3);scale:.36}}` +
  `.spb-gulp[data-state="furl"] .spb-gp-ch,.spb-gulp[data-state="pending"] .spb-gp-ch,.spb-gulp[data-state="done"] .spb-gp-ch{opacity:0}` +
  `.spb-gulp[data-state="furl"],.spb-gulp[data-state="pending"],.spb-gulp[data-state="done"]{--fx:var(--cx);--sx:var(--ix)}` +
  `.spb-gulp[data-state="furl"] .spb-gp-shade--pill,.spb-gulp[data-state="pending"] .spb-gp-shade--pill,.spb-gulp[data-state="done"] .spb-gp-shade--pill{opacity:0;transition-duration:.13s}` +
  `.spb-gulp[data-state="furl"] .spb-gp-shade--disc,.spb-gulp[data-state="pending"] .spb-gp-shade--disc,.spb-gulp[data-state="done"] .spb-gp-shade--disc{opacity:1}` +
  `.spb-gulp[data-state="return"] .spb-gp-shade--disc{transition-duration:.13s}` +
  `.spb-gp-ring{position:absolute;z-index:4;pointer-events:none;left:50%;top:50%;width:calc(var(--h) * 1.28);height:calc(var(--h) * 1.28);translate:-50% -50%;rotate:-90deg;` +
  `fill:none;stroke:var(--gp-ring-c);stroke-width:2.4;stroke-linecap:round;opacity:0;transition:opacity .22s linear}` +
  `.spb-gp-ring circle{stroke-dasharray:0 100}` +
  `.spb-gulp[data-state="pending"] .spb-gp-ring,.spb-gulp[data-state="done"] .spb-gp-ring{opacity:1}` +
  `.spb-gulp[data-state="pending"] .spb-gp-ring circle{animation:spb-gp-draw .5s var(--e-out) forwards}` +
  `.spb-gulp[data-state="done"] .spb-gp-ring circle{animation:spb-gp-seal .34s var(--e-out) both}` +
  `.spb-gulp[data-state="return"] .spb-gp-ring circle{stroke-dasharray:100 100}` +
  `@keyframes spb-gp-draw{from{stroke-dasharray:0 100}to{stroke-dasharray:92 100}}` +
  `@keyframes spb-gp-seal{from{stroke-dasharray:92 100}to{stroke-dasharray:100 100}}` +
  `.spb-gulp[data-state="return"] .spb-gp-ch{animation:spb-gp-back .26s var(--e-out) .2s both}` +
  `@keyframes spb-gp-back{from{opacity:0}to{opacity:1}}` +
  `@media (prefers-reduced-motion:reduce){.spb-gulp,.spb-gulp *,.spb-gulp *::before,.spb-gulp *::after{animation-duration:.01ms !important;animation-iteration-count:1 !important;` +
  `animation-delay:0s !important;transition-duration:.01ms !important;transition-delay:0s !important}.spb-gulp[data-state="eat"] .spb-gp-ch{opacity:0}}`;

// ---------- Glass Glare (a light front sweeps across the pill, then rests; pure CSS) ----------
const GLARE =
  `.spb-glare{--gl-bg:#141926;--gl-fg:rgba(255,255,255,.85);--gl-edge:rgba(255,255,255,.12);--gl-c1:#2640ff;--gl-c2:#ff33c2;--gl-c3:#ff5205;--gl-front:to left;` +
  `position:relative;isolation:isolate;overflow:hidden;border:1px solid var(--gl-edge);border-radius:var(--spb-r,999px);` +
  `padding:calc(var(--spb-py,10px) + 4px) calc(var(--spb-px,18px) + 10px);background:var(--gl-bg);color:var(--gl-fg);` +
  `box-shadow:inset 0 1px 0 rgba(255,255,255,.08),inset 0 0 22px rgba(38,64,255,.12);transition:transform .1s ease}` +
  `.spb-glare:active{transform:scale(.97)}` +
  `.spb-glare .spb-gl-t{position:relative;z-index:2}` +
  `.spb-glare::before,.spb-glare::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;` +
  `background-image:linear-gradient(var(--gl-front),transparent 0%,var(--gl-c1) 38%,var(--gl-c2) 74%,var(--gl-c3) 96%,transparent 100%);` +
  `background-size:60% 100%;background-repeat:no-repeat;background-position:250% 0;animation:spb-gl 3.4s cubic-bezier(.55,0,.25,1) infinite}` +
  `.spb-glare::before{z-index:1;opacity:.4;filter:blur(8px)}` +
  `.spb-glare::after{z-index:3;padding:1px;opacity:.95;` +
  `-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;` +
  `mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask-composite:exclude}` +
  `@keyframes spb-gl{0%{background-position:250% 0}62%,100%{background-position:-250% 0}}` +
  `@media (prefers-reduced-motion:reduce){.spb-glare::before,.spb-glare::after{animation:none;background-position:50% 0}}` +
  `.spb-glare.spb-v-secondary{--gl-bg:#f4f5f8;--gl-fg:#111827;--gl-edge:rgba(0,0,0,.12)}` +
  `.spb-glare.spb-v-secondary::before{opacity:.3}` +
  `.spb-glare.spb-v-accent{--gl-bg:${A};--gl-fg:${ON};--gl-edge:rgba(255,255,255,.25);--gl-c1:#ffffff;--gl-c2:#ffd6f4;--gl-c3:#fff2c2}` +
  `.spb-glare.spb-v-danger{--gl-bg:#2a0f12;--gl-fg:#fff;--gl-edge:rgba(255,120,120,.2);--gl-c1:#ff2e2e;--gl-c2:#ff7a45;--gl-c3:#ffd166}` +
  `.spb-glare.spb-v-minimal{--gl-bg:transparent;--gl-fg:currentColor;--gl-edge:rgba(127,127,127,.35)}` +
  dk(".spb-glare.spb-v-secondary", "--gl-bg:#171b26;--gl-fg:#f3f4f6;--gl-edge:rgba(255,255,255,.14)");

// ---------- Create Menu (button opens into a 3 x 2 menu; open/close is done by CreateButton.tsx) ----------
const CREATE =
  `.spb-create{--cr-layer:#fff;--cr-fg:#111827;--cr-feint:#6b7280;--cr-bd:#c4c8d0;--cr-ac:var(--cr-fg);` +
  `position:relative;display:inline-block;padding:0;border:0;background:none;font-size:var(--spb-fs,14px)}` +
  dk(".spb-create", "--cr-layer:#14161b;--cr-fg:#f3f4f6;--cr-feint:#9ca3af;--cr-bd:#3a3f4a") +
  `.spb-create.spb-v-secondary{--cr-layer:#111;--cr-fg:#f5f5f5;--cr-feint:#a3a3a3;--cr-bd:#404040}` +
  `.spb-create.spb-v-accent{--cr-ac:${A}}` +
  `.spb-create.spb-v-danger{--cr-ac:#e53935}` +
  `.spb-create.spb-v-minimal{--cr-layer:transparent}` +
  `.spb-cr-trig{position:relative;display:flex;align-items:center;justify-content:center;gap:.5rem;margin:0;border:0;outline:0;` +
  `background-color:var(--cr-layer);background-image:repeating-linear-gradient(119deg,color-mix(in srgb,var(--cr-fg) 6%,transparent) 0,color-mix(in srgb,var(--cr-fg) 6%,transparent) 1px,transparent 1px,transparent 5px);` +
  `color:var(--cr-fg);padding:calc(var(--spb-py,10px) + 2px) calc(var(--spb-px,18px) + 4px);cursor:pointer;` +
  `font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:calc(var(--spb-fs,14px) * .8);font-weight:var(--spb-weight,600);` +
  `letter-spacing:.14em;text-transform:uppercase;line-height:1;white-space:nowrap}` +
  `.spb-cr-trig:focus-visible{outline:2px solid var(--cr-ac);outline-offset:3px}` +
  `.spb-create[data-open="true"] .spb-cr-trig{visibility:hidden}` +
  `.spb-cr-c{position:absolute;width:10px;height:10px;border:1.5px solid var(--cr-ac);pointer-events:none;z-index:1}` +
  `.spb-cr-c1{top:-1px;left:-1px;border-right:0;border-bottom:0}.spb-cr-c2{top:-1px;right:-1px;border-left:0;border-bottom:0}` +
  `.spb-cr-c3{bottom:-1px;left:-1px;border-right:0;border-top:0}.spb-cr-c4{bottom:-1px;right:-1px;border-left:0;border-top:0}` +
  `.spb-cr-x{display:inline-flex;align-items:center;justify-content:center;font-size:.8em;color:var(--cr-ac)}` +
  `.spb-cr-trig .spb-cr-x{rotate:45deg}` +
  `.spb-cr-panel{position:absolute;left:0;top:0;z-index:30;box-sizing:border-box;width:min(22rem,90vw);background:var(--cr-layer);border:1px dotted var(--cr-bd);color:var(--cr-fg);` +
  `box-shadow:0 16px 48px rgba(0,0,0,.28);opacity:0;visibility:hidden;pointer-events:none;transform:translateY(8px) scale(.94);transform-origin:top left;` +
  `transition:opacity .25s ease,transform .35s cubic-bezier(.22,1,.36,1),visibility 0s linear .35s}` +
  `.spb-create[data-open="true"] .spb-cr-panel{opacity:1;visibility:visible;pointer-events:auto;transform:none;transition:opacity .25s ease,transform .35s cubic-bezier(.22,1,.36,1),visibility 0s}` +
  `.spb-cr-head{display:flex;align-items:center;justify-content:space-between;padding:.875rem 1.1rem;border-bottom:1px dotted var(--cr-bd);box-sizing:border-box}` +
  `.spb-cr-title{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--cr-feint)}` +
  `.spb-cr-close{display:flex;align-items:center;justify-content:center;margin:-.5rem;padding:.5rem;border:0;background:none;color:var(--cr-fg);font-size:10px;cursor:pointer}` +
  `.spb-cr-close:focus-visible,.spb-cr-cell:focus-visible{outline:2px solid var(--cr-ac);outline-offset:-2px}` +
  `.spb-cr-grid{display:grid;grid-template-columns:repeat(3,1fr)}` +
  `.spb-cr-cell{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.55rem;margin:0;padding:1.1rem .5rem;border:0;background:transparent;` +
  `color:var(--cr-feint);cursor:pointer;font:inherit;opacity:0;transition:opacity .3s ease}` +
  `.spb-create[data-open="true"] .spb-cr-cell{opacity:1;transition-delay:calc(var(--i) * 50ms + 100ms)}` +
  `.spb-cr-cell:not(:nth-child(3n)){border-right:1px dotted var(--cr-bd)}.spb-cr-cell:nth-child(-n+3){border-bottom:1px dotted var(--cr-bd)}` +
  `.spb-cr-cell::before{content:"";position:absolute;inset:0;background:color-mix(in srgb,var(--cr-ac) 12%,transparent);opacity:0;transition:opacity .15s ease;pointer-events:none}` +
  `.spb-cr-cell:hover::before{opacity:1}` +
  `.spb-cr-cell>*{position:relative}` +
  `.spb-cr-ic{width:1.5rem;height:1.5rem;fill:currentColor}` +
  `.spb-cr-lbl{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:10px;line-height:1;letter-spacing:.1em;text-transform:uppercase;color:var(--cr-fg)}` +
  `@media (prefers-reduced-motion:reduce){.spb-cr-panel,.spb-cr-cell,.spb-cr-cell::before{transition-duration:.01ms !important;transition-delay:0s !important}}`;

const DESIGN_CSS: Record<ButtonDesignId, string> = {
  classic: CLASSIC,
  texture: TEXTURE,
  geist: GEIST,
  shiny: SHINY,
  figma: FIGMA,
  arrow: ARROW,
  glow: GLOW,
  flame: FLAME,
  metal: METAL,
  liquid: LIQUID,
  join: JOIN,
  water: WATER,
  paint: PAINT,
  cyber: CYBER,
  iso: ISO,
  gradient: GRADIENT,
  coupon: COUPON,
  shimmer: SHIMMER,
  rainbow: RAINBOW,
  trace: TRACE,
  chrome: CHROME,
  gulp: GULP,
  glare: GLARE,
  create: CREATE,
};

// Pass only the design(s) you need. The client site needs just the chosen one.
export function buttonCss(designs: ButtonDesignId[]): string {
  return BASE + designs.map((d) => DESIGN_CSS[d]).join("");
}
