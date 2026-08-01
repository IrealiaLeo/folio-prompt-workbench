declare module "node:fs" {
  export function readFileSync(path: URL, encoding: "utf8"): string;
  export function readFileSync(path: URL): Uint8Array;
}

declare module "node:zlib" {
  export function inflateSync(data: Uint8Array): Uint8Array;
}
