import { resolve } from 'node:path';
import { collectConfigReport } from '../core/config.ts';
import { collectDoctorReport } from '../core/doctor.ts';
import type { ParsedArgs } from '../types.ts';

export function doctorProject(args: ParsedArgs): void {
  const report = args.config
    ? collectConfigReport(resolve(args.config))
    : collectDoctorReport(resolve(args.target ?? '.'));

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
