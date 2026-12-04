import { secureHeaders } from "hono/secure-headers";

const self = ["'self'"];
const none = ["'none'"];

// A route that sets its own header keeps it: files and generated pages are
// sandboxed by their own policy.
export const securityHeaders = secureHeaders({
  overwrite: false,
  contentSecurityPolicy: {
    defaultSrc: self,
    // Dithering masks and cat heads are data: URLs; cropped photos are blobs.
    // Agents show pictures and media found on the web (D-059).
    imgSrc: ["'self'", "https:", "data:", "blob:"],
    mediaSrc: ["'self'", "https:", "data:", "blob:"],
    // A2UI and Markdown lay themselves out with style attributes.
    styleSrc: ["'self'", "'unsafe-inline'"],
    objectSrc: none,
    baseUri: self,
    formAction: self,
    frameAncestors: none,
  },
  strictTransportSecurity: "max-age=31536000; includeSubDomains",
  xFrameOptions: "DENY",
  referrerPolicy: "no-referrer",
});
