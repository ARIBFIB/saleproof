// Preview ke andar ke chhote "nakli" modules: shadcn ui, cn(), next/*.
// Ye plain JavaScript strings hain jo iframe mein blob modules banti hain.

export const UI_NAMES = ["button", "input", "textarea", "label", "badge", "card", "separator", "skeleton"];

const MK = `function mk(tag,base,name){var C=React.forwardRef(function(p,ref){return React.createElement(tag,Object.assign({},p,{ref:ref,className:cn(base,p.className)}))});C.displayName=name;return C}`;

export const SHIMS: Record<string, string> = {
  utils: `import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs){return twMerge(clsx(inputs));}
export default cn;`,

  "ui-button": `import * as React from "react";
import { cn } from "@sp/utils";
var v={default:"bg-primary text-primary-foreground hover:bg-primary/90",destructive:"bg-destructive text-destructive-foreground hover:bg-destructive/90",outline:"border border-input bg-background hover:bg-accent hover:text-accent-foreground",secondary:"bg-secondary text-secondary-foreground hover:bg-secondary/80",ghost:"hover:bg-accent hover:text-accent-foreground",link:"text-primary underline-offset-4 hover:underline"};
var s={default:"h-10 px-4 py-2",sm:"h-9 rounded-md px-3",lg:"h-11 rounded-md px-8",icon:"h-10 w-10"};
export function buttonVariants(o){o=o||{};return cn("inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",v[o.variant||"default"],s[o.size||"default"],o.className)}
export var Button=React.forwardRef(function(p,ref){var q=Object.assign({},p);var variant=q.variant,size=q.size,cls=q.className;delete q.variant;delete q.size;delete q.className;delete q.asChild;return React.createElement("button",Object.assign({ref:ref,className:buttonVariants({variant:variant,size:size,className:cls})},q))});
export default Button;`,

  "ui-input": `import * as React from "react";
import { cn } from "@sp/utils";
export var Input=React.forwardRef(function(p,ref){return React.createElement("input",Object.assign({},p,{ref:ref,className:cn("flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",p.className)}))});
export default Input;`,

  "ui-textarea": `import * as React from "react";
import { cn } from "@sp/utils";
export var Textarea=React.forwardRef(function(p,ref){return React.createElement("textarea",Object.assign({},p,{ref:ref,className:cn("flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",p.className)}))});
export default Textarea;`,

  "ui-label": `import * as React from "react";
import { cn } from "@sp/utils";
${MK}
export var Label=mk("label","text-sm font-medium leading-none","Label");
export default Label;`,

  "ui-badge": `import * as React from "react";
import { cn } from "@sp/utils";
var bv={default:"border-transparent bg-primary text-primary-foreground",secondary:"border-transparent bg-secondary text-secondary-foreground",destructive:"border-transparent bg-destructive text-destructive-foreground",outline:"text-foreground"};
export function badgeVariants(o){o=o||{};return cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",bv[o.variant||"default"],o.className)}
export function Badge(p){var q=Object.assign({},p);var v=q.variant,c=q.className;delete q.variant;delete q.className;return React.createElement("div",Object.assign({},q,{className:badgeVariants({variant:v,className:c})}))}
export default Badge;`,

  "ui-card": `import * as React from "react";
import { cn } from "@sp/utils";
${MK}
export var Card=mk("div","rounded-lg border bg-card text-card-foreground shadow-sm","Card");
export var CardHeader=mk("div","flex flex-col space-y-1.5 p-6","CardHeader");
export var CardTitle=mk("h3","text-2xl font-semibold leading-none tracking-tight","CardTitle");
export var CardDescription=mk("p","text-sm text-muted-foreground","CardDescription");
export var CardContent=mk("div","p-6 pt-0","CardContent");
export var CardFooter=mk("div","flex items-center p-6 pt-0","CardFooter");
export default Card;`,

  "ui-separator": `import * as React from "react";
import { cn } from "@sp/utils";
export function Separator(p){var o=p.orientation==="vertical";return React.createElement("div",{role:"separator",className:cn("shrink-0 bg-border",o?"h-full w-px":"h-px w-full",p.className)})}
export default Separator;`,

  "ui-skeleton": `import * as React from "react";
import { cn } from "@sp/utils";
export function Skeleton(p){return React.createElement("div",Object.assign({},p,{className:cn("animate-pulse rounded-md bg-muted",p.className)}))}
export default Skeleton;`,

  "next-image": `import * as React from "react";
export default function Image(props){var p=Object.assign({},props);var s=p.src;if(s&&typeof s==="object")s=s.src;delete p.fill;delete p.priority;delete p.quality;delete p.placeholder;delete p.blurDataURL;p.src=s;return React.createElement("img",p)}`,

  "next-link": `import * as React from "react";
export default function Link(props){var p=Object.assign({},props);p.href=typeof p.href==="string"?p.href:"#";return React.createElement("a",p)}`,

  "next-navigation": `export function useRouter(){return {push:function(){},replace:function(){},back:function(){},forward:function(){},refresh:function(){},prefetch:function(){}}}
export function usePathname(){return "/"}
export function useSearchParams(){return new URLSearchParams()}
export function useParams(){return {}}
export function redirect(){}
export function notFound(){}`,

  "next-themes": `import * as React from "react";
export function ThemeProvider(p){return React.createElement(React.Fragment,null,p.children)}
export function useTheme(){return {theme:"dark",resolvedTheme:"dark",setTheme:function(){},themes:["light","dark"]}}`,
};