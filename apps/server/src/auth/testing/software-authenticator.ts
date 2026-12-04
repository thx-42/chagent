import {
  createHash,
  generateKeyPairSync,
  type KeyObject,
  randomBytes,
  sign,
} from "node:crypto";
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoBase64URL, isoCBOR } from "@simplewebauthn/server/helpers";

type Bytes = Uint8Array<ArrayBuffer>;

type StoredCredential = {
  idBase64: string;
  privateKey: KeyObject;
  userHandle: Bytes;
  counter: number;
};

type CborValue = Parameters<typeof isoCBOR.encode>[0];
type CborMap = Map<string | number, CborValue>;

const FLAG_USER_PRESENT = 0x01;
const FLAG_USER_VERIFIED = 0x04;
const FLAG_ATTESTED_DATA = 0x40;
const ES256 = -7;
const AAGUID = new Uint8Array(16);

function concatBytes(...parts: Bytes[]): Bytes {
  const total = parts.reduce((size, part) => size + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function sha256(data: Bytes): Bytes {
  return new Uint8Array(createHash("sha256").update(data).digest());
}

function uint32(value: number): Bytes {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
}

function clientDataJSON(
  type: "webauthn.create" | "webauthn.get",
  challenge: string,
  origin: string,
): { bytes: Bytes; encoded: string } {
  const json = JSON.stringify({ type, challenge, origin, crossOrigin: false });
  const bytes = new Uint8Array(Buffer.from(json, "utf8"));
  return { bytes, encoded: isoBase64URL.fromBuffer(bytes) };
}

function cosePublicKey(publicKey: KeyObject): CborMap {
  const jwk = publicKey.export({ format: "jwk" });
  if (!jwk.x || !jwk.y) {
    throw new Error("Software authenticator could not export its public key.");
  }
  return new Map<string | number, CborValue>([
    [1, 2],
    [3, ES256],
    [-1, 1],
    [-2, isoBase64URL.toBuffer(jwk.x)],
    [-3, isoBase64URL.toBuffer(jwk.y)],
  ]);
}

function attestationObject(authData: Bytes): Bytes {
  const object = new Map<string | number, CborValue>([
    ["fmt", "none"],
    ["attStmt", new Map<string | number, CborValue>()],
    ["authData", authData],
  ]);
  return isoCBOR.encode(object);
}

type CredentialStore = Map<string, StoredCredential>;

function buildRegistration(
  credentials: CredentialStore,
  origin: string,
  options: PublicKeyCredentialCreationOptionsJSON,
): RegistrationResponseJSON {
  const rpId = options.rp.id;
  if (!rpId) throw new Error("Registration options are missing the RP id.");

  const credentialId = new Uint8Array(randomBytes(16));
  const idBase64 = isoBase64URL.fromBuffer(credentialId);
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const client = clientDataJSON("webauthn.create", options.challenge, origin);
  const counter = 0;
  const authData = concatBytes(
    sha256(new Uint8Array(Buffer.from(rpId, "utf8"))),
    new Uint8Array([
      FLAG_USER_PRESENT | FLAG_USER_VERIFIED | FLAG_ATTESTED_DATA,
    ]),
    uint32(counter),
    AAGUID,
    uint32(credentialId.length).slice(2),
    credentialId,
    isoCBOR.encode(cosePublicKey(publicKey)),
  );
  credentials.set(idBase64, {
    idBase64,
    privateKey,
    userHandle: isoBase64URL.toBuffer(options.user.id),
    counter,
  });
  return {
    id: idBase64,
    rawId: idBase64,
    response: {
      clientDataJSON: client.encoded,
      attestationObject: isoBase64URL.fromBuffer(attestationObject(authData)),
      transports: ["internal"],
    },
    authenticatorAttachment: "platform",
    clientExtensionResults: {},
    type: "public-key",
  };
}

function selectCredential(
  credentials: CredentialStore,
  options: PublicKeyCredentialRequestOptionsJSON,
): StoredCredential {
  const allowed = options.allowCredentials;
  if (allowed && allowed.length > 0) {
    for (const descriptor of allowed) {
      const credential = credentials.get(descriptor.id);
      if (credential) return credential;
    }
    throw new Error("No known credential matches the requested options.");
  }
  const first = credentials.values().next().value;
  if (!first) throw new Error("This authenticator has no credential yet.");
  return first;
}

function buildAuthentication(
  credentials: CredentialStore,
  origin: string,
  options: PublicKeyCredentialRequestOptionsJSON,
): AuthenticationResponseJSON {
  const credential = selectCredential(credentials, options);
  credential.counter += 1;
  const client = clientDataJSON("webauthn.get", options.challenge, origin);
  const authenticatorData = concatBytes(
    sha256(new Uint8Array(Buffer.from(options.rpId ?? "", "utf8"))),
    new Uint8Array([FLAG_USER_PRESENT | FLAG_USER_VERIFIED]),
    uint32(credential.counter),
  );
  const signature = sign(
    "sha256",
    concatBytes(authenticatorData, sha256(client.bytes)),
    credential.privateKey,
  );
  return {
    id: credential.idBase64,
    rawId: credential.idBase64,
    response: {
      clientDataJSON: client.encoded,
      authenticatorData: isoBase64URL.fromBuffer(authenticatorData),
      signature: isoBase64URL.fromBuffer(new Uint8Array(signature)),
      userHandle: isoBase64URL.fromBuffer(credential.userHandle),
    },
    authenticatorAttachment: "platform",
    clientExtensionResults: {},
    type: "public-key",
  };
}

export function createSoftwareAuthenticator(origin: string) {
  const credentials: CredentialStore = new Map();
  return {
    register(options: PublicKeyCredentialCreationOptionsJSON) {
      return buildRegistration(credentials, origin, options);
    },
    authenticate(options: PublicKeyCredentialRequestOptionsJSON) {
      return buildAuthentication(credentials, origin, options);
    },
  };
}
