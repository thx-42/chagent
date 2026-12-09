import { expect, test } from "vitest";
import { parseListeningPorts } from "./project-ports.ts";

const tcp = [
  "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode",
  "   0: 00000000:1435 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 41255 1 0000000000000000 100 0 0 10 0",
  "   1: 0100007F:0CEA 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 41301 1 0000000000000000 100 0 0 10 0",
  "   2: 0200A8C0:A2B4 0100A8C0:01BB 01 00000000:00000000 02:000A7B2C 00000000  1000        0 41377 2 0000000000000000 20 4 30 10 -1",
].join("\n");

const tcp6 = [
  "  sl  local_address                         remote_address                        st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode",
  "   0: 00000000000000000000000000000000:1435 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 41256 1 0000000000000000 100 0 0 10 0",
  "   1: 00000000000000000000000001000000:1F90 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 41400 1 0000000000000000 100 0 0 10 0",
  "   2: 0000000000000000FFFF00000100007F:9C40 0000000000000000FFFF00000100007F:D2A6 06 00000000:00000000 03:00001570 00000000     0        0 0 3 0000000000000000",
].join("\n");

test("reads listening IPv4 and IPv6 sockets, one per port, sorted", () => {
  expect(parseListeningPorts(`${tcp}\n${tcp6}\n`)).toEqual([
    { port: 3306, address: "127.0.0.1" },
    { port: 5173, address: "0.0.0.0" },
    { port: 8080, address: "::1" },
  ]);
});

test("ignores sockets that are not listening and unreadable lines", () => {
  expect(parseListeningPorts(tcp.split("\n").slice(3).join("\n"))).toEqual([]);
  expect(parseListeningPorts("garbage\n   0: ZZ:1435 x 0A")).toEqual([]);
});

test("writes an IPv4-mapped IPv6 address in its short form", () => {
  const line =
    "   0: 0000000000000000FFFF00000100007F:1F90 00000000000000000000000000000000:0000 0A 0";
  expect(parseListeningPorts(line)).toEqual([
    { port: 8080, address: "::ffff:127.0.0.1" },
  ]);
});

test("leaves out Docker's embedded DNS on 127.0.0.11", () => {
  const dns =
    "   0: 0B00007F:9871 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 1 1 0000000000000000 100 0 0 10 0";
  expect(parseListeningPorts(dns)).toEqual([]);
});

test("leaves out the project's editor", () => {
  // 127.0.0.1:13337 (0x3419), where code-server listens.
  const editor =
    "   0: 0100007F:3419 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 1 1 0000000000000000 100 0 0 10 0";
  expect(parseListeningPorts(editor)).toEqual([]);
});
