import type { Ad } from "@/lib/types";
import { isImage } from "@/lib/format";

export default function AdBox({ ad, wide }: { ad: Ad; wide?: boolean }) {
  return (
    <a href={ad.link} target="_blank" rel="noopener noreferrer sponsored" className={"ad" + (wide ? " ad-wide" : "")}>
      {isImage(ad.image) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ad.image} alt="" className="ad-pic" />
      ) : null}
      <div className="ad-body">
        <span className="ad-tag">Ad</span>
        <strong>{ad.title}</strong>
        {ad.text ? <span>{ad.text}</span> : null}
      </div>
    </a>
  );
}