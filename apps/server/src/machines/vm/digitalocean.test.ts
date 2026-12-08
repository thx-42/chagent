import { utils } from "ssh2";
import { afterEach, beforeEach, expect, test } from "vitest";
import { digitaloceanProvider } from "./digitalocean.ts";
import {
  type FakeDigitalocean,
  startFakeDigitalocean,
} from "./digitalocean-testing.ts";

const token = "do-test-token";
let fake: FakeDigitalocean;

beforeEach(async () => {
  fake = await startFakeDigitalocean({ token });
});

afterEach(async () => {
  await fake.close();
});

const input = {
  name: "chagent-build-a1b2c3",
  size: "s-2vcpu-4gb",
  region: "fra1",
  sshPublicKey: utils.generateKeyPairSync("ed25519").public,
  hostKey: "ssh-ed25519 BBBB",
  userData: "#cloud-config\n",
};

const provider = () =>
  digitaloceanProvider({ apiKey: token, baseUrl: fake.url, pollMs: 5 });

test("sizes come from every page, only those still available", async () => {
  const sizes = await provider().sizes();

  expect(sizes).toEqual([
    {
      id: "s-2vcpu-4gb",
      cores: 2,
      memoryGb: 4,
      diskGb: 80,
      arch: "x86_64",
      currency: "USD",
      prices: [
        { region: "fra1", hourly: 0.03571, monthly: 24 },
        { region: "ams3", hourly: 0.03571, monthly: 24 },
      ],
    },
    expect.objectContaining({ id: "c-4", cores: 4, memoryGb: 8 }),
  ]);
});

test("a Droplet gets our account key and user data, then runs with its public address", async () => {
  const digitalocean = provider();

  const server = await digitalocean.create(input);
  const first = await digitalocean.status(server.externalId);
  const second = await digitalocean.status(server.externalId);

  const [key] = [...fake.keys.values()];
  expect(fake.created[0]).toMatchObject({
    name: input.name,
    size: "s-2vcpu-4gb",
    image: "ubuntu-24-04-x64",
    region: "fra1",
    ssh_keys: [key?.id],
    user_data: "#cloud-config\n",
  });
  expect(key?.public_key).toBe(input.sshPublicKey);
  expect(first.state).toBe("starting");
  expect(second).toEqual({ state: "running", host: "127.0.0.1" });
});

test("a key already on the account is reused, not added again", async () => {
  const digitalocean = provider();

  await digitalocean.create(input);
  await digitalocean.create({ ...input, name: "chagent-other-d4e5f6" });

  expect(fake.keys.size).toBe(1);
  const posts = fake.calls.filter(
    (call) => call.method === "POST" && call.path === "/v2/account/keys",
  );
  expect(posts).toHaveLength(1);
  expect(fake.created[1]?.ssh_keys).toEqual(fake.created[0]?.ssh_keys);
});

test("stop, resume, snapshot, recreate from the image and remove", async () => {
  const digitalocean = provider();
  const { externalId } = await digitalocean.create(input);

  await digitalocean.stop(externalId);
  expect((await digitalocean.status(externalId)).state).toBe("stopped");
  await digitalocean.resume(externalId);
  expect((await digitalocean.status(externalId)).state).toBe("running");
  const { imageId } = await digitalocean.snapshot(externalId);
  await digitalocean.remove(externalId);
  await digitalocean.createFromImage({ ...input, imageId });

  expect(fake.droplets.has(Number(externalId))).toBe(false);
  expect(imageId).toBe(String(7_700_000 + Number(externalId)));
  expect(fake.created[1]).toMatchObject({ image: Number(imageId) });
});

test("a refused token and a refused request are told apart", async () => {
  const refused = digitaloceanProvider({ apiKey: "wrong", baseUrl: fake.url });

  await expect(refused.sizes()).rejects.toMatchObject({
    code: "VM_PROVIDER_REFUSED",
  });
  await expect(
    provider().create({ ...input, size: "unknown" }),
  ).rejects.toMatchObject({
    code: "VM_PROVIDER_FAILED",
    message: expect.stringContaining("invalid size"),
  });
});
