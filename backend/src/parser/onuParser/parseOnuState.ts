export function parseOnuState(output: string) {
  const result: Record<string, any> = {};

  if (!output) return result;

  // Remove ANSI
  output = output.replace(/\x1B\[[0-9;]*[A-Za-z]/g, "");

  const regex =
    /(GPON\d+\/\d+:\d+)(enable|disable)(enable|disable)(working|offline|dyinggasp|deactivated|configFail)([A-Z0-9a-z]{12})/g;

  let match: RegExpExecArray | null;

  while ((match = regex.exec(output)) !== null) {
    result[match[1]] = {
      onuIndex: match[1],
      adminState: match[2],
      omccState: match[3],
      phaseState: match[4],
      serialNumber: match[5],
    };
  }

  return result;
}