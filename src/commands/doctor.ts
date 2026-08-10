import { resolve } from 'node:path';
import { collectDoctorReport } from '../core/doctor.ts';
import type { ParsedArgs } from '../types.ts';

export function doctorProject(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const report = collectDoctorReport(target);

  if (report.errors.length > 0) {
    for (const error of report.errors) {
      console.error(`ERROR ${error}`);
    }
    process.exit(1);
  }

  for (const path of report.ok) {
    console.log(`OK ${path}`);
  }
}
