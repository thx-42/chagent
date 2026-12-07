import { describe, expect, it } from "vitest";
import {
  emptySshForm,
  type SshForm,
  sshFormIssues,
} from "./add-machine-model.ts";

const valid: SshForm = {
  name: "nas-maison",
  host: "192.168.1.20",
  port: "22",
  username: "teo",
  workspaceId: "ws1",
  keyRef: "{{vault:nas_key}}",
};

describe("sshFormIssues", () => {
  it("accepts a complete form", () => {
    expect(sshFormIssues(valid)).toEqual([]);
  });

  it("flags every missing field of an empty form but the port", () => {
    expect(sshFormIssues(emptySshForm)).toEqual([
      "name",
      "host",
      "username",
      "workspaceId",
      "keyRef",
    ]);
  });

  it("rejects ports outside 1-65535 or not numeric", () => {
    for (const port of ["0", "65536", "22a", "", "-1"]) {
      expect(sshFormIssues({ ...valid, port })).toEqual(["port"]);
    }
    expect(sshFormIssues({ ...valid, port: "65535" })).toEqual([]);
  });

  it("rejects user names and vault references the server refuses", () => {
    expect(sshFormIssues({ ...valid, username: "Teo" })).toEqual(["username"]);
    expect(sshFormIssues({ ...valid, keyRef: "nas_key" })).toEqual(["keyRef"]);
    expect(sshFormIssues({ ...valid, keyRef: "{{vault:Nas Key}}" })).toEqual([
      "keyRef",
    ]);
  });
});
