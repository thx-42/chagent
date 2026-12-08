import { type VmSize, z } from "@chagent/shared";
import { AppError } from "../../errors.ts";
import type {
  VmCreateInput,
  VmProvider,
  VmServer,
  VmStatus,
} from "./provider.ts";

/** Hetzner Cloud's API (docs.hetzner.cloud, OpenAPI cloud.spec.json, read 2026-12-08). */
export const hetznerBaseUrl = "https://api.hetzner.cloud/v1";

/** The system image chagent's cloud-init is written for. */
const systemImage = "ubuntu-24.04";

const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

const serverSchema = z.object({
  id: z.number().int(),
  status: z.string(),
  public_net: z.object({
    ipv4: z.object({ ip: z.string() }).nullable(),
  }),
});

const serverReplySchema = z.object({ server: serverSchema });

const amountSchema = z.object({ gross: z.string() });

const serverTypeSchema = z.object({
  name: z.string(),
  cores: z.number(),
  memory: z.number(),
  disk: z.number(),
  architecture: z.enum(["x86", "arm"]),
  prices: z.array(
    z.object({
      location: z.string(),
      price_hourly: amountSchema,
      price_monthly: amountSchema,
    }),
  ),
  locations: z.array(
    z.object({
      name: z.string(),
      available: z.boolean().optional(),
      deprecation: z.object({}).loose().nullable(),
    }),
  ),
});

const serverTypesSchema = z.object({
  server_types: z.array(serverTypeSchema),
  meta: z.object({
    pagination: z.object({ next_page: z.number().int().nullable() }),
  }),
});

const pricingSchema = z.object({
  pricing: z.object({ currency: z.string() }),
});

const imageReplySchema = z.object({
  image: z.object({ id: z.number().int() }),
});

export type HetznerOptions = {
  /** The account's API token, resolved from the vault for this call only. */
  apiKey: string;
  /** Tests point this at a local fake. */
  baseUrl?: string | undefined;
};

type Request = { method: string; path: string; body?: unknown };

function unreachable(cause: unknown): AppError {
  return new AppError(
    "VM_PROVIDER_FAILED",
    "machines:errors.vmProviderUnreachable",
    { cause },
  );
}

/** A refused call, with Hetzner's own message (never the token). */
async function refusal(response: Response): Promise<AppError> {
  if (response.status === 401 || response.status === 403) {
    return new AppError(
      "VM_PROVIDER_REFUSED",
      "machines:errors.vmProviderRefused",
    );
  }
  const parsed = errorSchema.safeParse(await response.json().catch(() => null));
  return new AppError(
    "VM_PROVIDER_FAILED",
    "machines:errors.vmProviderFailed",
    {
      params: {
        status: response.status,
        detail: parsed.success
          ? parsed.data.error.message
          : response.statusText,
      },
    },
  );
}

function caller(options: HetznerOptions) {
  const base = options.baseUrl ?? hetznerBaseUrl;
  return async <T>(request: Request, schema: z.ZodType<T>): Promise<T> => {
    let response: Response;
    try {
      response = await fetch(`${base}${request.path}`, {
        method: request.method,
        headers: {
          authorization: `Bearer ${options.apiKey}`,
          "content-type": "application/json",
          "user-agent": "chagent",
        },
        ...(request.body !== undefined && {
          body: JSON.stringify(request.body),
        }),
      });
    } catch (cause) {
      throw unreachable(cause);
    }
    if (!response.ok) throw await refusal(response);
    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw unreachable(parsed.error);
    return parsed.data;
  };
}

function statusOf(server: z.infer<typeof serverSchema>): VmStatus {
  const host = server.public_net.ipv4?.ip ?? null;
  if (server.status === "running") return { state: "running", host };
  if (server.status === "off" || server.status === "stopping") {
    return { state: "stopped", host };
  }
  return { state: "starting", host };
}

/** A server type, priced only where it can still be created. */
function sizeOf(
  type: z.infer<typeof serverTypeSchema>,
  currency: string,
): VmSize {
  const open = new Set(
    type.locations
      .filter((place) => place.available !== false && !place.deprecation)
      .map((place) => place.name),
  );
  return {
    id: type.name,
    cores: type.cores,
    memoryGb: type.memory,
    diskGb: type.disk,
    arch: type.architecture === "arm" ? "aarch64" : "x86_64",
    currency,
    prices: type.prices
      .filter((price) => open.has(price.location))
      .map((price) => ({
        region: price.location,
        hourly: Number(price.price_hourly.gross),
        monthly: Number(price.price_monthly.gross),
      })),
  };
}

type Call = ReturnType<typeof caller>;

async function createServer(
  call: Call,
  input: VmCreateInput,
  image: string,
): Promise<VmServer> {
  const { server } = await call(
    {
      method: "POST",
      path: "/servers",
      body: {
        name: input.name,
        server_type: input.size,
        image,
        ...(input.region !== undefined && { location: input.region }),
        user_data: input.userData,
        labels: { "managed-by": "chagent" },
      },
    },
    serverReplySchema,
  );
  return { externalId: String(server.id), host: statusOf(server).host };
}

/** Every server type, page by page, in the account's currency. */
async function sizesOf(call: Call): Promise<VmSize[]> {
  const { pricing } = await call(
    { method: "GET", path: "/pricing" },
    pricingSchema,
  );
  const sizes: VmSize[] = [];
  let page: number | null = 1;
  while (page !== null) {
    const reply: z.infer<typeof serverTypesSchema> = await call(
      { method: "GET", path: `/server_types?per_page=50&page=${page}` },
      serverTypesSchema,
    );
    for (const type of reply.server_types) {
      const size = sizeOf(type, pricing.currency);
      if (size.prices.length > 0) sizes.push(size);
    }
    page = reply.meta.pagination.next_page;
  }
  return sizes;
}

const anyReply = z.object({}).loose();

/** Hetzner Cloud: plain `fetch`, every answer read by a schema (D-149). */
export function hetznerProvider(options: HetznerOptions): VmProvider {
  const call = caller(options);
  const action = async (externalId: string, name: string) => {
    await call(
      { method: "POST", path: `/servers/${externalId}/actions/${name}` },
      anyReply,
    );
  };
  return {
    sizes: () => sizesOf(call),
    create: (input) => createServer(call, input, systemImage),
    createFromImage: (input) => createServer(call, input, input.imageId),
    async status(externalId) {
      const { server } = await call(
        { method: "GET", path: `/servers/${externalId}` },
        serverReplySchema,
      );
      return statusOf(server);
    },
    // A graceful ACPI shutdown; Hetzner still bills a stopped server.
    stop: (externalId) => action(externalId, "shutdown"),
    resume: (externalId) => action(externalId, "poweron"),
    async remove(externalId) {
      await call(
        { method: "DELETE", path: `/servers/${externalId}` },
        anyReply,
      );
    },
    async snapshot(externalId) {
      const { image } = await call(
        {
          method: "POST",
          path: `/servers/${externalId}/actions/create_image`,
          body: { type: "snapshot", description: "chagent" },
        },
        imageReplySchema,
      );
      return { imageId: String(image.id) };
    },
  };
}
