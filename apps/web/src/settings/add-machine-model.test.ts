import { describe, expect, it } from "vitest";
import {
  emptySshForm,
  failedInstallStep,
  installStepKeys,
  installStepStates,
  type SshForm,
  sshFormIssues,
  sudoCommand,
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

describe("installStepStates", () => {
  it("shows all six steps waiting while the route works", () => {
    const states = installStepStates({ status: "pending" });
    expect(states.map((step) => step.key)).toEqual([
      "system",
      "linger",
      "docker",
      "node",
      "upload",
      "service",
    ]);
    expect(states.every((step) => step.state === "pending")).toBe(true);
  });

  it("marks each step the server answered as done", () => {
    const steps = installStepStates({
      status: "report",
      steps: installStepKeys.map((key) => ({ key, state: "done" as const })),
    });
    expect(steps.every((step) => step.state === "done")).toBe(true);
  });

  it("shows the report's states, later steps waiting, and nothing on an error", () => {
    const steps = [
      { key: "system", state: "done" },
      {
        key: "linger",
        state: "failed",
        detail: "sudo loginctl enable-linger 'teo'",
      },
    ] as const;
    expect(
      installStepStates({ status: "report", steps: [...steps] }).map(
        (step) => step.state,
      ),
    ).toEqual(["done", "failed", "pending", "pending", "pending", "pending"]);
    expect(
      installStepStates({ status: "error" }).every(
        (step) => step.state === "pending",
      ),
    ).toBe(true);
    expect(failedInstallStep([...steps])?.key).toBe("linger");
    expect(sudoCommand(steps[1].detail)).toBe(
      "sudo loginctl enable-linger 'teo'",
    );
    expect(sudoCommand("permission denied")).toBeNull();
  });
});
