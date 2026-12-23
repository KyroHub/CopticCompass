import { copyFile, mkdir, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import sharp from "sharp";

type IconTarget = {
  defaultSource: string;
  fit: "contain" | "cover";
  label: string;
  opaque: boolean;
  path: string;
  size: number;
};

const DEFAULT_TAB_SOURCE = "public/logo/Coptic_Compass_Pictogram_X1.svg";
const DEFAULT_APPLE_SOURCE = "public/logo/square_logo_1.jpg";
const VECTOR_TAB_TARGET = "src/app/icon1.svg";

const targets: readonly IconTarget[] = [
  {
    defaultSource: DEFAULT_TAB_SOURCE,
    fit: "contain",
    label: "app icon",
    opaque: false,
    path: "src/app/icon.png",
    size: 512,
  },
  {
    defaultSource: DEFAULT_APPLE_SOURCE,
    fit: "cover",
    label: "apple touch icon",
    opaque: true,
    path: "src/app/apple-icon.png",
    size: 180,
  },
];

function getCliSourceOverride() {
  const sourceFlagIndex = process.argv.indexOf("--source");

  if (sourceFlagIndex === -1) {
    return null;
  }

  const source = process.argv[sourceFlagIndex + 1];

  if (!source) {
    throw new Error("Missing source path after --source.");
  }

  return source;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const kib = bytes / 1024;

  if (kib < 1024) {
    return `${kib.toFixed(1)} KiB`;
  }

  return `${(kib / 1024).toFixed(2)} MiB`;
}

async function generateIcon(sourcePath: string, target: IconTarget) {
  const outputPath = resolve(process.cwd(), target.path);
  await mkdir(dirname(outputPath), { recursive: true });

  await sharp(sourcePath, { density: 300 })
    .rotate()
    .resize(target.size, target.size, {
      background: target.opaque
        ? { alpha: 1, b: 255, g: 255, r: 255 }
        : { alpha: 0, b: 0, g: 0, r: 0 },
      fit: target.fit,
      withoutEnlargement: false,
    })
    .png({
      adaptiveFiltering: true,
      compressionLevel: 9,
      palette: target.opaque,
    })
    .toFile(outputPath);

  const { size } = await stat(outputPath);
  console.log(
    `Generated ${target.label}: ${target.path} (${target.size}x${target.size}, ${formatBytes(size)})`,
  );
}

async function copyVectorTabIcon(sourcePath: string) {
  const outputPath = resolve(process.cwd(), VECTOR_TAB_TARGET);
  await mkdir(dirname(outputPath), { recursive: true });
  await copyFile(sourcePath, outputPath);
  const { size } = await stat(outputPath);
  console.log(
    `Copied vector tab icon: ${VECTOR_TAB_TARGET} (${formatBytes(size)})`,
  );
}

async function main() {
  const sourceOverride = getCliSourceOverride();

  if (!sourceOverride) {
    const vectorSourcePath = resolve(process.cwd(), DEFAULT_TAB_SOURCE);
    await copyVectorTabIcon(vectorSourcePath);
  }

  for (const target of targets) {
    const sourcePath = resolve(
      process.cwd(),
      sourceOverride ?? target.defaultSource,
    );
    const metadata = await sharp(sourcePath).metadata();
    console.log(
      `Generating ${target.label} from ${sourcePath} (${metadata.width ?? "?"}x${metadata.height ?? "?"})`,
    );
    await generateIcon(sourcePath, target);
  }
}

await main();
