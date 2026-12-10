import type { Alert, Cage } from "../types";

export const CALAMITY_ALERT_PARAMETER = "culture_unit_calamity";
const CALAMITY_MESSAGE_PREFIX = "FINS_CALAMITY:";

export interface CultureUnitCalamityReport {
  calamityType: string;
  damagePercentage: number;
  description?: string;
  photos: string[];
  dateReported: string;
  updatedBy: string;
  resolutionStatus?: string;
  resolutionNotes?: string;
  resolvedDate?: string;
  validationStatus?: "pending" | "approved" | "rejected";
  validatedBy?: string;
  validatedAt?: string;
  validationNotes?: string;
}

export interface CalamitySpeciesSummary {
  species: string;
  affectedCultureUnits: number;
  affectedFish: number;
  estimatedDeadFish: number;
}

export const serializeCalamityReport = (
  report: CultureUnitCalamityReport,
): string => `${CALAMITY_MESSAGE_PREFIX}${JSON.stringify(report)}`;

export const parseCalamityReport = (
  alert: Alert | undefined,
): CultureUnitCalamityReport | null => {
  if (
    !alert ||
    alert.parameter !== CALAMITY_ALERT_PARAMETER ||
    !alert.message.startsWith(CALAMITY_MESSAGE_PREFIX)
  ) {
    return null;
  }

  try {
    return JSON.parse(
      alert.message.slice(CALAMITY_MESSAGE_PREFIX.length),
    ) as CultureUnitCalamityReport;
  } catch {
    return null;
  }
};

export const findCalamityAlert = (
  alerts: Alert[],
  cageId: string,
): Alert | undefined =>
  alerts.find(
    (alert) =>
      alert.cageId === cageId &&
      alert.parameter === CALAMITY_ALERT_PARAMETER,
  );

export const calculateCalamitySpeciesSummary = (
  cages: Cage[],
  alerts: Alert[],
): CalamitySpeciesSummary[] => {
  const summary = new Map<string, CalamitySpeciesSummary>();

  alerts.forEach((alert) => {
    const report = parseCalamityReport(alert);
    if (
      !report ||
      alert.status !== "active" ||
      report.validationStatus === "rejected"
    ) {
      return;
    }
    const cage = cages.find((item) => item.id === alert.cageId);
    if (!cage) return;
    const species = cage.species || "Unassigned species";
    const population = cage.currentPopulation ?? 0;
    const deadFish = Math.round(
      population * (report.damagePercentage / 100),
    );
    const current = summary.get(species) ?? {
      species,
      affectedCultureUnits: 0,
      affectedFish: 0,
      estimatedDeadFish: 0,
    };
    current.affectedCultureUnits += 1;
    current.affectedFish += population;
    current.estimatedDeadFish += deadFish;
    summary.set(species, current);
  });

  return [...summary.values()].sort(
    (a, b) => b.estimatedDeadFish - a.estimatedDeadFish,
  );
};

const readAsDataUrl = (file: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read the selected photo"));
    reader.readAsDataURL(file);
  });

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not process ${file.name}`));
    };
    image.src = objectUrl;
  });

const canvasToBlob = (
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Could not compress the selected photo")),
      "image/jpeg",
      quality,
    );
  });

export async function compressPhotoToDataUrl(
  file: File,
  maxBytes: number,
): Promise<{ dataUrl: string; compressed: boolean }> {
  if (file.size <= maxBytes) {
    return { dataUrl: await readAsDataUrl(file), compressed: false };
  }

  const image = await loadImage(file);
  const maxDimension = 2560;
  const initialScale = Math.min(
    1,
    maxDimension / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * initialScale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * initialScale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Photo compression is unavailable");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  let quality = 0.86;
  let compressed = await canvasToBlob(canvas, quality);
  while (compressed.size > maxBytes && quality > 0.42) {
    quality -= 0.1;
    compressed = await canvasToBlob(canvas, quality);
  }

  while (compressed.size > maxBytes && canvas.width > 640) {
    const resized = document.createElement("canvas");
    resized.width = Math.max(640, Math.round(canvas.width * 0.8));
    resized.height = Math.max(1, Math.round(canvas.height * 0.8));
    const resizedContext = resized.getContext("2d");
    if (!resizedContext) throw new Error("Photo compression is unavailable");
    resizedContext.drawImage(canvas, 0, 0, resized.width, resized.height);
    canvas.width = resized.width;
    canvas.height = resized.height;
    context.drawImage(resized, 0, 0);
    compressed = await canvasToBlob(canvas, 0.72);
  }

  if (compressed.size > maxBytes) {
    throw new Error(`${file.name} could not be compressed below 10 MB`);
  }

  return { dataUrl: await readAsDataUrl(compressed), compressed: true };
}
