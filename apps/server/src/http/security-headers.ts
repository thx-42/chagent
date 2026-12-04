import { secureHeaders } from "hono/secure-headers";

const self = ["'self'"];
const none = ["'none'"];

export const securityHeaders = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: self,
    // Dithering masks and cat heads are data: URLs; cropped photos are blobs.
    imgSrc: ["'self'", "data:", "blob:"],
    objectSrc: none,
    baseUri: self,
    formAction: self,
    frameAncestors: none,
  },
  strictTransportSecurity: "max-age=31536000; includeSubDomains",
  xFrameOptions: "DENY",
  referrerPolicy: "no-referrer",
});
