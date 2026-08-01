import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import composerSource from "../src/ui/composer-view.ts?raw";
import orbSource from "../src/ui/orb-view.ts?raw";
import traySource from "../src-tauri/src/tray.rs?raw";

function asset(path: string): URL {
  return new URL(`../src-tauri/icons/${path}`, import.meta.url);
}

function uint32(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! * 0x1000000
    + bytes[offset + 1]! * 0x10000
    + bytes[offset + 2]! * 0x100
    + bytes[offset + 3]!;
}

function pngMetadata(path: string): { width: number; height: number; alpha: boolean } {
  return pngMetadataFromBytes(readFileSync(asset(path)));
}

function pngMetadataFromBytes(bytes: Uint8Array): { width: number; height: number; alpha: boolean } {
  expect([...bytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  return {
    width: uint32(bytes, 16),
    height: uint32(bytes, 20),
    alpha: bytes[25] === 4 || bytes[25] === 6,
  };
}

function containsAscii(bytes: Uint8Array, value: string): boolean {
  const target = [...value].map((character) => character.charCodeAt(0));
  return bytes.some((_, offset) => target.every((byte, index) => bytes[offset + index] === byte));
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + length));
}

function concat(parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function paeth(left: number, up: number, upperLeft: number): number {
  const estimate = left + up - upperLeft;
  const leftDistance = Math.abs(estimate - left);
  const upDistance = Math.abs(estimate - up);
  const upperLeftDistance = Math.abs(estimate - upperLeft);
  if (leftDistance <= upDistance && leftDistance <= upperLeftDistance) return left;
  return upDistance <= upperLeftDistance ? up : upperLeft;
}

function decodePngAlpha(bytes: Uint8Array): { width: number; height: number; alpha: Uint8Array } {
  let width = 0;
  let height = 0;
  const compressed: Uint8Array[] = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = uint32(bytes, offset);
    const type = ascii(bytes, offset + 4, 4);
    const data = bytes.slice(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = uint32(data, 0);
      height = uint32(data, 4);
      expect(data[8]).toBe(8);
      expect(data[9]).toBe(6);
    }
    if (type === "IDAT") compressed.push(data);
    offset += length + 12;
  }
  const inflated = inflateSync(concat(compressed));
  const stride = width * 4;
  const pixels = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const inputRow = y * (stride + 1);
    const filter = inflated[inputRow]!;
    for (let x = 0; x < stride; x += 1) {
      const raw = inflated[inputRow + 1 + x]!;
      const output = y * stride + x;
      const left = x >= 4 ? pixels[output - 4]! : 0;
      const up = y > 0 ? pixels[output - stride]! : 0;
      const upperLeft = y > 0 && x >= 4 ? pixels[output - stride - 4]! : 0;
      const predictor = filter === 0 ? 0
        : filter === 1 ? left
          : filter === 2 ? up
            : filter === 3 ? Math.floor((left + up) / 2)
              : paeth(left, up, upperLeft);
      pixels[output] = (raw + predictor) & 0xff;
    }
  }
  const alpha = new Uint8Array(width * height);
  for (let index = 0; index < alpha.length; index += 1) alpha[index] = pixels[index * 4 + 3]!;
  return { width, height, alpha };
}

function alphaBounds(image: ReturnType<typeof decodePngAlpha>): { left: number; right: number; top: number; bottom: number } {
  let minX = image.width;
  let minY = image.height;
  let maxX = -1;
  let maxY = -1;
  image.alpha.forEach((alpha, index) => {
    if (alpha === 0) return;
    const x = index % image.width;
    const y = Math.floor(index / image.width);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });
  return { left: minX, right: image.width - 1 - maxX, top: minY, bottom: image.height - 1 - maxY };
}

function expectSafeCenteredBounds(bytes: Uint8Array): void {
  const image = decodePngAlpha(bytes);
  const bounds = alphaBounds(image);
  for (const margin of Object.values(bounds)) {
    expect(margin / image.width).toBeGreaterThanOrEqual(0.08);
    expect(margin / image.width).toBeLessThanOrEqual(0.12);
  }
  expect(Math.abs(bounds.left - bounds.right)).toBeLessThanOrEqual(1);
  expect(Math.abs(bounds.top - bounds.bottom)).toBeLessThanOrEqual(1);
}

function icnsChunk(bytes: Uint8Array, target: string): Uint8Array {
  for (let offset = 8; offset < bytes.length;) {
    const type = ascii(bytes, offset, 4);
    const length = uint32(bytes, offset + 4);
    if (type === target) return bytes.slice(offset + 8, offset + length);
    offset += length;
  }
  throw new Error(`Missing ICNS chunk: ${target}`);
}

describe("Folio brand asset contract", () => {
  it.each([
    ["32x32.png", 32],
    ["64x64.png", 64],
    ["128x128.png", 128],
    ["128x128@2x.png", 256],
    ["icon.png", 512],
  ] as const)("keeps %s square, RGBA, and at its standard size", (path, side) => {
    expect(pngMetadata(path)).toEqual({ width: side, height: side, alpha: true });
  });

  it("contains a complete Retina-capable ICNS family", () => {
    const bytes = readFileSync(asset("icon.icns"));
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe("icns");
    for (const chunk of ["ic07", "ic08", "ic09", "ic10", "ic11", "ic12", "ic13", "ic14"]) {
      expect(containsAscii(bytes, chunk), `missing ${chunk}`).toBe(true);
    }
    const largest = icnsChunk(bytes, "ic10");
    expect(pngMetadataFromBytes(largest)).toEqual({ width: 1024, height: 1024, alpha: true });
    expectSafeCenteredBounds(largest);
  });

  it("uses the original dark geometric SVG as the single UI master", () => {
    const svg = readFileSync(asset("app-icon.svg"), "utf8");
    expect(svg).toContain('viewBox="0 0 512 512"');
    expect(svg).toContain('transform="translate(51.2 51.2) scale(.8)"');
    expect(svg).toContain('rx="132" fill="#252724"');
    expect(svg).toContain('x="142" y="142" width="228" height="228"');
    expect(composerSource).toContain('app-icon.svg?url');
    expect(orbSource).toContain('app-icon.svg?url');
    expect(traySource).toContain("default_window_icon()");
    expect(traySource).not.toContain("fallback_icon");
  });

  it.each(["32x32.png", "64x64.png", "128x128.png", "128x128@2x.png", "icon.png"])(
    "keeps %s alpha bounds centered with an 8%-12% safe margin",
    (path) => expectSafeCenteredBounds(readFileSync(asset(path))),
  );

  it("keeps ICO coverage for standard and high-density Windows sizes", () => {
    const bytes = readFileSync(asset("icon.ico"));
    const count = bytes[4]! + bytes[5]! * 256;
    const sizes = Array.from({ length: count }, (_, index) => {
      const widthByte = bytes[6 + index * 16]!;
      return widthByte === 0 ? 256 : widthByte;
    });
    expect(sizes).toEqual([32, 16, 24, 48, 64, 256]);
  });

  it("binds packaging and transparent windows to the canonical assets", () => {
    const config = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8")) as {
      app: { windows: Array<{ label: string; transparent: boolean; decorations: boolean; shadow: boolean }> };
      bundle: { icon: string[] };
    };
    expect(config.bundle.icon).toEqual([
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico",
    ]);
    for (const label of ["orb", "composer"]) {
      const window = config.app.windows.find((item) => item.label === label);
      expect(window).toMatchObject({ transparent: true, decorations: false, shadow: false });
    }
  });
});
