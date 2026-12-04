import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { MemberAvatar } from "./member-avatar.tsx";

const human = {
  id: "m1",
  kind: "human" as const,
  handle: "teo",
  displayName: "Teo",
};

test("shows the photo when there is one, the cat otherwise", () => {
  const photo = renderToStaticMarkup(
    <MemberAvatar
      member={{ ...human, avatarUrl: "/api/avatars/a.webp" }}
      size={32}
    />,
  );
  expect(photo).toContain('src="/api/avatars/a.webp"');

  const cat = renderToStaticMarkup(
    <MemberAvatar member={{ ...human, avatarUrl: null }} size={32} />,
  );
  expect(cat).toContain("<svg");
  expect(cat).not.toContain("<img");
});
