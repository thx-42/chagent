import {
  type SimpleIcon,
  siAirtable,
  siAtlassian,
  siClickup,
  siCloudflare,
  siGithub,
  siGitlab,
  siGmail,
  siGoogle,
  siGooglecalendar,
  siGoogledrive,
  siHuggingface,
  siIntercom,
  siLinear,
  siMiro,
  siNeon,
  siNetlify,
  siNotion,
  siPaypal,
  siPosthog,
  siSentry,
  siSquare,
  siStripe,
  siSupabase,
  siTodoist,
  siWebflow,
  siWix,
} from "simple-icons";
import { cn } from "../lib/cn.ts";

/** By the server's technical name, as our catalog installs them. */
const brands: Record<string, SimpleIcon> = {
  airtable: siAirtable,
  atlassian: siAtlassian,
  clickup: siClickup,
  cloudflare: siCloudflare,
  github: siGithub,
  gitlab: siGitlab,
  gmail: siGmail,
  google: siGoogle,
  "google-calendar": siGooglecalendar,
  "google-drive": siGoogledrive,
  huggingface: siHuggingface,
  intercom: siIntercom,
  linear: siLinear,
  miro: siMiro,
  neon: siNeon,
  netlify: siNetlify,
  notion: siNotion,
  paypal: siPaypal,
  posthog: siPosthog,
  sentry: siSentry,
  square: siSquare,
  stripe: siStripe,
  supabase: siSupabase,
  todoist: siTodoist,
  webflow: siWebflow,
  wix: siWix,
};

const tile = "inline-flex flex-none items-center justify-center rounded-sm";

/** A service's logo, or its initial when we have none. */
export function ServiceLogo({
  name,
  title,
  small = false,
}: {
  name: string;
  title: string;
  /** Sized to sit in a line of text. */
  small?: boolean;
}) {
  const brand = brands[name.replace(/-\d+$/, "")];
  const box = cn(tile, small ? "size-5" : "size-7");
  if (!brand) {
    return (
      <span
        aria-hidden="true"
        className={cn(box, "bg-accent-soft text-xs font-bold text-ink")}
      >
        {title.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  // Brand colors are made for a light ground, in both themes.
  return (
    <span aria-hidden="true" className={cn(box, "bg-white")}>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={small ? "size-3.5" : "size-4"}
        fill={`#${brand.hex}`}
      >
        <path d={brand.path} />
      </svg>
    </span>
  );
}
