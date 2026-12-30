/**
 * Studio 3D export_options contract shared between server, studio-3d-client,
 * and landing-next.
 */
import { z } from 'zod';

export const Studio3DUnitSchema = z.enum(['mm', 'cm', 'm', 'in', 'ft']);
export type Studio3DUnit = z.infer<typeof Studio3DUnitSchema>;

export const Studio3DFormatSchema = z.enum(['glb', 'stl', 'step', 'obj']);
export type Studio3DFormat = z.infer<typeof Studio3DFormatSchema>;

export const Studio3DExportOptionsSchema = z.object({
  format: Studio3DFormatSchema.default('glb'),
  unit: Studio3DUnitSchema.default('mm'),
  scale: z.number().positive().default(1),
  include_normals: z.boolean().default(true),
  include_textures: z.boolean().default(true),
  center_origin: z.boolean().default(false),
  binary: z.boolean().default(true),
});
export type Studio3DExportOptions = z.infer<typeof Studio3DExportOptionsSchema>;
