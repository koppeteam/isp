export interface OnuInfo {
  onuIndex: string;
  slot: number;
  pon: number;
  onu: number;
  model: string;
  profile: string;
  mode: string;
  serialNumber: string;
}

export function parseShowOnuInfo(output: string): OnuInfo[] {
  // Remove ANSI escape sequences
  output = output
    .replace(/\x1B\[[0-9;]*[A-Za-z]/g, "")
    .replace(/\r/g, "");

  const result: OnuInfo[] = [];

  for (const raw of output.split("\n")) {
    const line = raw.trim();

    if (!line.startsWith("GPON")) continue;

    const match = line.match(
      /^(GPON\d+\/\d+:\d+)(.+?)(default)(sn|password)([A-Za-z0-9]+)$/i
    );

    if (!match) continue;

    const [, onuIndex, model, profile, mode, serialNumber] = match;

    const pos = onuIndex.match(/GPON(\d+)\/(\d+):(\d+)/)!;

    result.push({
      onuIndex,
      slot: Number(pos[1]),
      pon: Number(pos[2]),
      onu: Number(pos[3]),
      model: model.trim(),
      profile,
      mode,
      serialNumber,
    });
  }

  return result;
}