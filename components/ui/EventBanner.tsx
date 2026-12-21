import type { EventItem } from "@/lib/types";
import { BANNER_PRESETS } from "@/lib/data";

/* Event banner: uploaded poster image or gradient preset
   (eventBannerHTML in the original). */
export default function EventBanner({ ev }: { ev: EventItem }) {
  if (ev.bannerImage) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={ev.bannerImage} alt={ev.title} className="w-full h-36 object-cover rounded-xl" />
    );
  }
  const preset = BANNER_PRESETS.find((p) => p.id === ev.bannerPreset) || BANNER_PRESETS[0];
  return (
    <div
      style={{ background: preset.css }}
      className="w-full h-32 rounded-xl p-4 flex flex-col justify-between text-white relative overflow-hidden"
    >
      <div className="flex items-center justify-between">
        <span className="px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-extrabold tracking-wider">
          {ev.circularCode}
        </span>
        <span className="text-[10px] font-bold opacity-85">{ev.startDate}</span>
      </div>
      <div>
        <p className="text-sm font-extrabold leading-snug line-clamp-2">{ev.title}</p>
      </div>
    </div>
  );
}
